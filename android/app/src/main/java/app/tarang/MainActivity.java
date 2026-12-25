package app.tarang;

import android.Manifest;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
import android.util.Log;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.Spinner;
import android.widget.TextView;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.exoplayer.ExoPlayer;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.util.Arrays;
import java.util.List;
import java.util.Scanner;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Plays the sample bulletin: fictional notifications through the full live pipeline. */
public final class MainActivity extends AppCompatActivity {

    private enum State { WAITING, LISTENING, TUNING, ON_AIR, PAUSED, FINISHED, PROBLEM }

    private static final String TAG = "Tarang";
    private static final String[] LANGUAGES = {
        "hinglish", "hindi", "marathi", "english", "gujarati", "bengali",
        "tamil", "telugu", "kannada", "malayalam", "punjabi", "odia"
    };
    private static final String[] LANGUAGE_NAMES = {
        "Hinglish", "हिन्दी", "मराठी", "English", "ગુજરાતી", "বাংলা",
        "தமிழ்", "తెలుగు", "ಕನ್ನಡ", "മലയാളം", "ਪੰਜਾਬੀ", "ଓଡ଼ିଆ"
    };

    private final ExecutorService network = Executors.newSingleThreadExecutor();
    private final BulletinClient client = new BulletinClient();
    private final ActivityResultLauncher<String> askForMicrophone = registerForActivityResult(
            new ActivityResultContracts.RequestPermission(), granted -> {
                if (granted) record();
                else fail(getString(R.string.needs_mic));
            });
    private VoiceRecorder recorder;
    private ExoPlayer player;
    private TextView status;
    private Button play;
    private Button ask;
    private Button tell;
    private Spinner language;
    private LinearLayout script;
    private JSONArray stories;
    private State state;
    private long tappedAt;
    /** Goes up with every tap on play, so late results from an old bulletin are ignored. */
    private volatile int run;
    private boolean allLinesReady;
    /** True while recording a reminder, false while recording a request. */
    private boolean telling;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        setContentView(R.layout.activity_main);
        status = findViewById(R.id.status);
        play = findViewById(R.id.play);
        ask = findViewById(R.id.ask);
        tell = findViewById(R.id.tell);
        language = findViewById(R.id.language);
        recorder = new VoiceRecorder(this);
        script = findViewById(R.id.script);
        ViewCompat.setOnApplyWindowInsetsListener(findViewById(R.id.root), (view, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars());
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            return insets;
        });
        language.setAdapter(new ArrayAdapter<>(
                this, android.R.layout.simple_spinner_dropdown_item, LANGUAGE_NAMES));
        stories = loadSample();

        player = new ExoPlayer.Builder(this).build();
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
            public void onPlaybackStateChanged(int playbackState) {
                if (playbackState == Player.STATE_ENDED && allLinesReady) show(State.FINISHED);
            }

            @Override
            public void onPlayerError(PlaybackException error) {
                fail(getString(R.string.lost));
            }
        });
        play.setOnClickListener(view -> onPlayTapped());
        ask.setOnClickListener(view -> onMicTapped(false));
        tell.setOnClickListener(view -> onMicTapped(true));
        show(State.WAITING);
    }

    private void onPlayTapped() {
        switch (state) {
            case LISTENING, TUNING -> {
                stop();
                show(State.WAITING);
            }
            case ON_AIR -> player.pause();
            case PAUSED -> player.play();
            default -> start(LANGUAGES[language.getSelectedItemPosition()], "");
        }
    }

    private void onMicTapped(boolean tellingNow) {
        if (state == State.LISTENING) {
            finishRecording();
            return;
        }
        telling = tellingNow;
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
            record();
        } else {
            askForMicrophone.launch(Manifest.permission.RECORD_AUDIO);
        }
    }

    private void record() {
        stop();
        script.removeAllViews();
        try {
            recorder.start(this::finishRecording);
            show(State.LISTENING);
        } catch (IOException | RuntimeException e) {
            Log.w(TAG, "could not record", e);
            fail(getString(R.string.needs_mic));
        }
    }

    private void finishRecording() {
        if (state != State.LISTENING) return;
        File clip = recorder.finish();
        if (clip == null) {
            fail(getString(R.string.too_short));
            return;
        }
        show(State.TUNING);
        int current = run;
        String path = telling ? "/tell" : "/ask";
        network.execute(() -> {
            try {
                JSONObject answer = client.listen(path, clip);
                runOnUiThread(() -> onHeard(current, path, answer));
            } catch (BulletinClient.ServerException e) {
                runOnUiThread(() -> failIfCurrent(current, e.getMessage()));
            } catch (IOException e) {
                Log.w(TAG, "request failed", e);
                runOnUiThread(() -> failIfCurrent(current, getString(R.string.offline)));
            } catch (JSONException e) {
                runOnUiThread(() -> failIfCurrent(current, getString(R.string.lost)));
            } finally {
                recorder.discard();
            }
        });
    }

    private void onHeard(int current, String path, JSONObject answer) {
        if (current != run || isDestroyed()) return;
        if (path.equals("/tell")) {
            String note = answer.optString("text");
            addReminder(note);
            show(State.WAITING);
            addScriptLine(getString(R.string.noted, note));
            return;
        }
        String heard = answer.optString("heard");
        // optString would turn a JSON null into the word "null", which matches no language.
        int wanted = Arrays.asList(LANGUAGES).indexOf(answer.optString("language"));
        if (wanted >= 0) language.setSelection(wanted);
        start(LANGUAGES[wanted >= 0 ? wanted : language.getSelectedItemPosition()], heard);
        addScriptLine(getString(R.string.you_asked, heard));
    }

    /** Builds a new list, because the network thread may still be reading the old one. */
    private void addReminder(String text) {
        try {
            JSONArray next = new JSONArray(stories.toString());
            next.put(new JSONObject()
                    .put("id", "note-" + next.length())
                    .put("category", "note")
                    .put("sender", getString(R.string.you))
                    .put("text", text)
                    .put("minutesAgo", 0));
            stories = next;
        } catch (JSONException e) {
            throw new IllegalStateException(e);
        }
    }

    private void start(String chosen, String request) {
        stop();
        int current = run;
        JSONArray news = stories;
        tappedAt = SystemClock.elapsedRealtime();
        allLinesReady = false;
        script.removeAllViews();
        show(State.TUNING);
        network.execute(() -> prepare(current, chosen, news, request));
    }

    /** Voices the lines one by one; the first plays while the rest are still being made. */
    private void prepare(int current, String chosen, JSONArray news, String request) {
        try {
            List<ScriptLine> lines = client.write(chosen, news, request);
            for (int i = 0; i < lines.size() && current == run; i++) {
                ScriptLine line = lines.get(i);
                File clip = new File(getCacheDir(), "line-" + current + "-" + i + ".mp3");
                client.speak(line, clip);
                boolean last = i == lines.size() - 1;
                runOnUiThread(() -> queue(current, line, clip, last));
            }
        } catch (BulletinClient.ServerException e) {
            runOnUiThread(() -> failIfCurrent(current, e.getMessage()));
        } catch (IOException e) {
            Log.w(TAG, "request failed", e);
            runOnUiThread(() -> failIfCurrent(current, getString(R.string.offline)));
        } catch (JSONException e) {
            runOnUiThread(() -> failIfCurrent(current, getString(R.string.lost)));
        }
    }

    private void queue(int current, ScriptLine line, File clip, boolean last) {
        if (current != run || isDestroyed()) return;
        addScriptLine(line.text());

        allLinesReady = last;
        boolean ranDry = player.getPlaybackState() == Player.STATE_ENDED;
        player.addMediaItem(MediaItem.fromUri(Uri.fromFile(clip)));
        if (player.getMediaItemCount() == 1) {
            player.prepare();
            player.play();
        } else if (ranDry) {
            player.seekTo(player.getMediaItemCount() - 1, 0);
        }
    }

    private void addScriptLine(String text) {
        TextView view = new TextView(this);
        view.setText(text);
        view.setTextSize(18);
        view.setTextColor(getColor(R.color.ink));
        view.setPadding(0, 16, 0, 16);
        script.addView(view);
    }

    private void failIfCurrent(int current, String message) {
        if (current == run && !isDestroyed()) fail(message);
    }

    private void fail(String message) {
        stop();
        show(State.PROBLEM);
        status.setText(message);
    }

    private void stop() {
        run++;
        client.cancelAll();
        recorder.cancel();
        player.stop();
        player.clearMediaItems();
        File[] clips = getCacheDir().listFiles((dir, name) -> name.startsWith("line-"));
        if (clips != null) for (File clip : clips) clip.delete();
    }

    private void show(State next) {
        state = next;
        boolean busy = next == State.TUNING || next == State.ON_AIR || next == State.PAUSED;
        boolean listening = next == State.LISTENING;
        language.setEnabled(!busy && !listening);
        ask.setEnabled(!busy && !(listening && telling));
        tell.setEnabled(!busy && !(listening && !telling));
        ask.setText(listening && !telling ? R.string.done : R.string.ask);
        tell.setText(listening && telling ? R.string.done : R.string.tell);
        status.setText(switch (next) {
            case WAITING -> getString(R.string.waiting, stories.length());
            case LISTENING -> getString(R.string.listening);
            case TUNING -> getString(R.string.tuning);
            case ON_AIR -> getString(R.string.on_air);
            case PAUSED -> getString(R.string.paused);
            case FINISHED -> getString(R.string.finished);
            case PROBLEM -> getString(R.string.lost);
        });
        play.setText(switch (next) {
            case WAITING, FINISHED -> R.string.play;
            case LISTENING, TUNING -> R.string.cancel;
            case ON_AIR -> R.string.pause;
            case PAUSED -> R.string.resume;
            case PROBLEM -> R.string.retry;
        });
    }

    private JSONArray loadSample() {
        try (InputStream in = getAssets().open("sample-stories.json");
                Scanner scanner = new Scanner(in, "UTF-8").useDelimiter("\\A")) {
            return new JSONArray(scanner.next());
        } catch (IOException | JSONException e) {
            throw new IllegalStateException("The bundled sample is broken", e);
        }
    }

    @Override
    protected void onStop() {
        super.onStop();
        // Never keep listening once Tara is off the screen.
        if (state == State.LISTENING) {
            stop();
            show(State.WAITING);
        }
    }

    @Override
    protected void onDestroy() {
        stop();
        network.shutdownNow();
        player.release();
        super.onDestroy();
    }
}
