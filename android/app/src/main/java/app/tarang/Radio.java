package app.tarang;

import android.content.Context;
import android.content.SharedPreferences;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;
import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.exoplayer.ExoPlayer;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Scanner;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Tara herself: her stories, her voice and what she is doing now. There is one per process, shared
 * by the screen and the wake word service. Use it only on the main thread.
 */
final class Radio {

    enum State { WAITING, LISTENING, TUNING, ON_AIR, PAUSED, FINISHED, PROBLEM }

    static final String[] LANGUAGES = {
        "hinglish", "hindi", "marathi", "english", "gujarati", "bengali",
        "tamil", "telugu", "kannada", "malayalam", "punjabi", "odia"
    };

    /** In the same order as LANGUAGES, like HELLOS. */
    static final String[] LANGUAGE_NAMES = {
        "Hinglish", "हिन्दी", "मराठी", "English", "ગુજરાતી", "বাংলা",
        "தமிழ்", "తెలుగు", "ಕನ್ನಡ", "മലയാളം", "ਪੰਜਾਬੀ", "ଓଡ଼ିଆ"
    };

    static final String[] HELLOS = {
        "Namaste! Main Tara hoon.", "नमस्ते! मैं तारा हूँ।", "नमस्कार! मी तारा.", "Hello! I’m Tara.",
        "નમસ્તે! હું તારા છું.", "নমস্কার! আমি তারা।", "வணக்கம்! நான் தாரா.", "నమస్కారం! నేను తారా.",
        "ನಮಸ್ಕಾರ! ನಾನು ತಾರಾ.", "നമസ്കാരം! ഞാൻ താര.", "ਸਤ ਸ੍ਰੀ ਅਕਾਲ! ਮੈਂ ਤਾਰਾ ਹਾਂ।", "ନମସ୍କାର! ମୁଁ ତାରା।"
    };

    private static final String TAG = "Tarang";

    private static final int LEVEL_CHECK_MS = 150;
    /** Quieter than this, out of 32767, counts as silence. */
    private static final int QUIET = 1200;
    private static final int NO_SPEECH_MS = 5000;
    private static final int END_OF_SPEECH_MS = 1300;

    private static Radio instance;

    static Radio get(Context context) {
        if (instance == null) instance = new Radio(context.getApplicationContext());
        return instance;
    }

    private interface Work {
        Runnable run() throws IOException, JSONException;
    }

    private final Context context;
    private final SharedPreferences settings;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService network = Executors.newSingleThreadExecutor();
    private final BulletinClient client = new BulletinClient();
    private final List<Runnable> listeners = new CopyOnWriteArrayList<>();
    private final List<String> lines = new ArrayList<>();
    private final VoiceRecorder recorder;
    private final ExoPlayer player;
    /** Short bundled clips, such as "Ji, boliye". */
    private MediaPlayer reply;
    private final List<Story> sample;
    private final StoryStore store;
    private final TaskStore tasks;
    private final ChosenApps apps;
    private State state = State.WAITING;
    private String problem = "";
    private long tappedAt;
    /** Goes up with every new action, so late results from an old one are ignored. */
    private volatile int run;
    private boolean allLinesReady;
    /** True while recording a reminder, false while recording a request. */
    private boolean telling;
    /** True from the wake word until the answer, when nobody is looking at the screen. */
    private boolean handsFree;

    private Radio(Context context) {
        this.context = context;
        settings = context.getSharedPreferences("radio", Context.MODE_PRIVATE);
        recorder = new VoiceRecorder(context);
        sample = loadSample();
        store = StoryStore.get(context);
        store.setListener(this::changed);
        tasks = TaskStore.get(context);
        apps = new ChosenApps(context);
        player = new ExoPlayer.Builder(context).build();
        player.setAudioAttributes(
                new AudioAttributes.Builder()
                        .setUsage(C.USAGE_MEDIA)
                        .setContentType(C.AUDIO_CONTENT_TYPE_SPEECH)
                        .build(),
                true);
        player.setHandleAudioBecomingNoisy(true);
        player.addListener(new Player.Listener() {
            @Override
            public void onIsPlayingChanged(boolean playing) {
                if (playing) {
                    if (state == State.TUNING) {
                        Log.d(TAG, "first speech after " + (SystemClock.elapsedRealtime() - tappedAt) + " ms");
                    }
                    show(State.ON_AIR);
                } else if (state == State.ON_AIR && player.getPlaybackState() == Player.STATE_READY) {
                    show(State.PAUSED);
                }
            }

            @Override
            public void onMediaItemTransition(MediaItem line, int reason) {
                changed();
            }

            @Override
            public void onPlaybackStateChanged(int playbackState) {
                if (playbackState == Player.STATE_ENDED && allLinesReady) show(State.FINISHED);
            }

            @Override
            public void onPlayerError(PlaybackException error) {
                fail(context.getString(R.string.lost));
            }
        });
    }

    void addListener(Runnable listener) {
        listeners.add(listener);
    }

    void removeListener(Runnable listener) {
        listeners.remove(listener);
    }

    State state() {
        return state;
    }

    List<String> lines() {
        return lines;
    }

    /** Which of lines() she is reading now, or -1. */
    int currentLine() {
        if (!isPlaying()) return -1;
        // What the listener asked for is printed above the bulletin, and has no sound.
        return lines.size() - player.getMediaItemCount() + player.getCurrentMediaItemIndex();
    }

    /** What the next bulletin would be about, newest first. The made-up sample comes last. */
    List<Story> stories() {
        long now = System.currentTimeMillis();
        List<Story> stories = store.recent(now);
        for (int i = 0; isSample() && i < sample.size() && stories.size() < StoryStore.MAX_STORIES; i++) {
            stories.add(sample.get(i));
        }
        return stories;
    }

    /** The to-do list. Tasks from the made-up sample go once there is real news. */
    List<Task> tasks() {
        if (!isSample()) {
            for (Story story : sample) tasks.removeIf(task -> task.source().equals(story.id()));
        }
        return tasks.list(System.currentTimeMillis());
    }

    /** What she is doing, in words, for the screen, the widget and the notification. */
    String status() {
        return switch (state) {
            case WAITING -> waiting();
            case LISTENING -> context.getString(R.string.listening);
            case TUNING -> context.getString(R.string.tuning);
            case ON_AIR -> context.getString(R.string.on_air);
            case PAUSED -> context.getString(R.string.paused);
            case FINISHED -> context.getString(R.string.finished);
            case PROBLEM -> problem;
        };
    }

    /** What press() would do now. */
    int button() {
        return switch (state) {
            case WAITING, FINISHED, PROBLEM -> R.string.play;
            case LISTENING, TUNING -> R.string.cancel;
            case ON_AIR -> R.string.pause;
            case PAUSED -> R.string.resume;
        };
    }

    /** How much news there is. */
    String waiting() {
        int count = stories().size();
        if (count == 0) return context.getString(R.string.no_news);
        return context.getResources().getQuantityString(
                isSample() ? R.plurals.waiting_sample : R.plurals.waiting, count, count);
    }

    /** True while she reads the made-up sample, before the listener has chosen any apps. */
    boolean isSample() {
        return !apps.isReading();
    }

    boolean isTelling() {
        return telling;
    }

    boolean isHandsFree() {
        return handsFree;
    }

    /** Nothing is playing, loading or recording. */
    boolean isIdle() {
        return state == State.WAITING || state == State.FINISHED || state == State.PROBLEM;
    }

    /** In the middle of a bulletin, even if it is paused. */
    boolean isPlaying() {
        return state == State.ON_AIR || state == State.PAUSED;
    }

    int language() {
        return Math.max(0, Arrays.asList(LANGUAGES).indexOf(settings.getString("language", LANGUAGES[0])));
    }

    void setLanguage(int index) {
        settings.edit().putString("language", LANGUAGES[index]).apply();
    }

    /** The big button: play, cancel, pause or resume, depending on what she is doing. */
    void press() {
        switch (state) {
            case LISTENING, TUNING -> cancel();
            case ON_AIR -> player.pause();
            case PAUSED -> player.play();
            default -> {
                stop();
                lines.clear();
                play("");
            }
        }
    }

    /** Skips to the next line, if it has been voiced yet. */
    void next() {
        if (isPlaying()) player.seekToNextMediaItem();
    }

    /** Starts this line again, or goes to the one before if it has only just begun. */
    void previous() {
        if (isPlaying()) player.seekToPrevious();
    }

    void cancel() {
        stop();
        show(State.WAITING);
    }

    /** Starts recording, or finishes if she is already listening. */
    void listen(boolean tell) {
        if (state == State.LISTENING) {
            finishRecording();
            return;
        }
        stop();
        lines.clear();
        telling = tell;
        record();
    }

    /** She heard her name: she answers, then listens for a request. */
    void wake() {
        stop();
        lines.clear();
        telling = false;
        handsFree = true;
        show(State.TUNING);
        say(R.raw.tara_yes, this::record);
    }

    void shareText(String text) {
        stop();
        lines.clear();
        // Tara cannot open links, so she should not read them out either.
        String words = text.replaceAll("https?://\\S+", "").trim();
        if (words.isEmpty()) {
            fail(context.getString(R.string.only_link));
            return;
        }
        sumUp("shared", "Shared", words);
    }

    void sharePhoto(Uri photo) {
        stop();
        lines.clear();
        show(State.TUNING);
        inBackground(() -> {
            String text = client.read(Photos.shrink(context, photo)).getString("text");
            return () -> sumUp("photo", "Photo", text);
        });
    }

    private void sumUp(String category, String sender, String text) {
        Story story = addStory(category, sender, text);
        try {
            start("", new JSONArray().put(story.toSend("n0", story.time())), true);
        } catch (JSONException e) {
            throw new IllegalStateException(e);
        }
    }

    private void record() {
        try {
            recorder.start(this::finishRecording);
        } catch (IOException | RuntimeException e) {
            Log.w(TAG, "could not record", e);
            fail(context.getString(R.string.needs_mic));
            return;
        }
        show(State.LISTENING);
        if (handsFree) checkLevel(run, SystemClock.elapsedRealtime(), 0, 0);
    }

    /** With nobody to tap Done, the recording ends when the listener stops talking. */
    private void checkLevel(int current, long startedAt, long spokeAt, int peak) {
        if (current != run || state != State.LISTENING) return;
        long now = SystemClock.elapsedRealtime();
        int level = recorder.loudness();
        int loudest = Math.max(peak, level);
        long lastSpoke = level > Math.max(QUIET, loudest / 5) ? now : spokeAt;
        if (lastSpoke == 0 && now - startedAt > NO_SPEECH_MS) {
            fail(context.getString(R.string.heard_nothing));
        } else if (lastSpoke != 0 && now - lastSpoke > END_OF_SPEECH_MS) {
            finishRecording();
        } else {
            main.postDelayed(() -> checkLevel(current, startedAt, lastSpoke, loudest), LEVEL_CHECK_MS);
        }
    }

    private void finishRecording() {
        if (state != State.LISTENING) return;
        File clip = recorder.finish();
        if (clip == null) {
            fail(context.getString(R.string.too_short));
            return;
        }
        show(State.TUNING);
        // A reminder only shows on the screen, so someone who is not looking has to use the screen for it.
        String path = telling ? "/tell" : handsFree ? "/ask" : "/ask?reminders=1";
        inBackground(() -> {
            try {
                JSONObject answer = client.listen(path, clip);
                return () -> onHeard(answer);
            } finally {
                recorder.discard();
            }
        });
    }

    private void onHeard(JSONObject answer) {
        if (telling || answer.has("reminder")) {
            String note = answer.optString(telling ? "text" : "reminder");
            tasks.addNote(addStory("note", context.getString(R.string.you), note));
            lines.add(context.getString(R.string.noted, note));
            show(State.WAITING);
            return;
        }
        String heard = answer.optString("heard");
        // optString would turn a JSON null into the word "null", which matches no language.
        int wanted = Arrays.asList(LANGUAGES).indexOf(answer.optString("language"));
        if (wanted >= 0) setLanguage(wanted);
        lines.add(context.getString(R.string.you_asked, heard));
        play(heard);
    }

    private Story addStory(String category, String sender, String text) {
        long now = System.currentTimeMillis();
        Story story = new Story(category + "-" + now, "", category, sender, text, now);
        store.put(story, now);
        return story;
    }

    /** A new list each time, because the network thread may still be reading the last one. */
    private JSONArray news() {
        try {
            JSONArray news = new JSONArray();
            long now = System.currentTimeMillis();
            // Real ids hold app names, so the backend gets plain numbers instead.
            for (Story story : stories()) news.put(story.toSend("n" + news.length(), now));
            return news;
        } catch (JSONException e) {
            throw new IllegalStateException(e);
        }
    }

    private void play(String request) {
        JSONArray news = news();
        if (news.length() == 0) fail(context.getString(R.string.no_news));
        else start(request, news, false);
    }

    /** Plays the news, or sums up one shared item if `brief`. */
    private void start(String request, JSONArray news, boolean brief) {
        int current = run;
        String chosen = LANGUAGES[language()];
        tappedAt = SystemClock.elapsedRealtime();
        allLinesReady = false;
        show(State.TUNING);
        // Voices the lines one by one; the first plays while the rest are still being made.
        inBackground(() -> {
            List<ScriptLine> script = client.write(chosen, news, request, brief);
            for (int i = 0; i < script.size() && current == run; i++) {
                ScriptLine line = script.get(i);
                File clip = new File(context.getCacheDir(), "line-" + current + "-" + i + ".mp3");
                client.speak(line, clip);
                boolean last = i == script.size() - 1;
                main.post(() -> {
                    if (current == run) queue(line, clip, last);
                });
            }
            return () -> {};
        });
    }

    private void queue(ScriptLine line, File clip, boolean last) {
        lines.add(line.text());
        allLinesReady = last;
        boolean ranDry = player.getPlaybackState() == Player.STATE_ENDED;
        player.addMediaItem(MediaItem.fromUri(Uri.fromFile(clip)));
        if (player.getMediaItemCount() == 1) {
            player.prepare();
            player.play();
        } else if (ranDry) {
            player.seekTo(player.getMediaItemCount() - 1, 0);
        }
        changed();
    }

    /** Runs `work` off the main thread, then its result on it, unless something newer has begun. */
    private void inBackground(Work work) {
        int current = run;
        network.execute(() -> {
            Runnable next;
            try {
                next = work.run();
            } catch (BulletinClient.ServerException | Photos.BadPhotoException e) {
                next = () -> fail(e.getMessage());
            } catch (IOException e) {
                Log.w(TAG, "request failed", e);
                next = () -> fail(context.getString(R.string.offline));
            } catch (JSONException e) {
                next = () -> fail(context.getString(R.string.lost));
            }
            Runnable result = next;
            main.post(() -> {
                if (current == run) result.run();
            });
        });
    }

    private void say(int clip, Runnable then) {
        int current = run;
        reply = MediaPlayer.create(context, clip);
        if (reply == null) {
            then.run();
            return;
        }
        reply.setOnCompletionListener(done -> {
            if (current != run) return;
            hush();
            then.run();
        });
        reply.start();
    }

    private void hush() {
        if (reply != null) reply.release();
        reply = null;
    }

    private void fail(String message) {
        boolean sayIt = handsFree;
        stop();
        problem = message;
        if (!sayIt) {
            show(State.PROBLEM);
            return;
        }
        // Not idle until she has finished, so the wake word does not listen to her.
        show(State.TUNING);
        say(R.raw.tara_sorry, () -> show(State.PROBLEM));
    }

    private void stop() {
        run++;
        handsFree = false;
        hush();
        client.cancelAll();
        recorder.cancel();
        player.stop();
        player.clearMediaItems();
        File[] clips = context.getCacheDir().listFiles((dir, name) -> name.startsWith("line-"));
        if (clips != null) for (File clip : clips) clip.delete();
    }

    private void show(State next) {
        state = next;
        if (isIdle()) handsFree = false;
        changed();
    }

    /** Asks every listener to look again. */
    void refresh() {
        changed();
    }

    private void changed() {
        for (Runnable listener : listeners) listener.run();
        TaraWidget.update(context, this);
    }

    private List<Story> loadSample() {
        try (InputStream in = context.getAssets().open("sample-stories.json");
                Scanner scanner = new Scanner(in, "UTF-8").useDelimiter("\\A")) {
            JSONArray saved = new JSONArray(scanner.next());
            long now = System.currentTimeMillis();
            List<Story> stories = new ArrayList<>();
            for (int i = 0; i < saved.length(); i++) {
                JSONObject story = saved.getJSONObject(i);
                stories.add(new Story(
                        story.getString("id"), "", story.getString("category"), story.getString("sender"),
                        story.getString("text"), now - story.getLong("minutesAgo") * 60_000));
            }
            return stories;
        } catch (IOException | JSONException e) {
            throw new IllegalStateException("The bundled sample is broken", e);
        }
    }
}
