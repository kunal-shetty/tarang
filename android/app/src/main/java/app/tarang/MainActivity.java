package app.tarang;

import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
import android.util.Log;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.Spinner;
import android.widget.TextView;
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
import java.util.List;
import java.util.Scanner;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONException;

/** Plays the sample bulletin: fictional notifications through the full live pipeline. */
public final class MainActivity extends AppCompatActivity {

    private enum State { WAITING, TUNING, ON_AIR, PAUSED, FINISHED, PROBLEM }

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
    private ExoPlayer player;
    private TextView status;
    private Button play;
    private Spinner language;
    private LinearLayout script;
    private JSONArray stories;
    private State state;
    private long tappedAt;
    /** Goes up with every tap on play, so late results from an old bulletin are ignored. */
    private volatile int run;
    private boolean allLinesReady;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        setContentView(R.layout.activity_main);
        status = findViewById(R.id.status);
        play = findViewById(R.id.play);
        language = findViewById(R.id.language);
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
        show(State.WAITING);
    }

    private void onPlayTapped() {
        switch (state) {
            case TUNING -> {
                stop();
                show(State.WAITING);
            }
            case ON_AIR -> player.pause();
            case PAUSED -> player.play();
            default -> start();
        }
    }

    private void start() {
        stop();
        int current = run;
        String chosen = LANGUAGES[language.getSelectedItemPosition()];
        tappedAt = SystemClock.elapsedRealtime();
        allLinesReady = false;
        script.removeAllViews();
        show(State.TUNING);
        network.execute(() -> prepare(current, chosen));
    }

    /** Voices the lines one by one; the first plays while the rest are still being made. */
    private void prepare(int current, String chosen) {
        try {
            List<ScriptLine> lines = client.write(chosen, stories);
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
            runOnUiThread(() -> failIfCurrent(current, getString(R.string.offline)));
        } catch (JSONException e) {
            runOnUiThread(() -> failIfCurrent(current, getString(R.string.lost)));
        }
    }

    private void queue(int current, ScriptLine line, File clip, boolean last) {
        if (current != run || isDestroyed()) return;
        TextView view = new TextView(this);
        view.setText(line.text());
        view.setTextSize(18);
        view.setTextColor(getColor(R.color.ink));
        view.setPadding(0, 16, 0, 16);
        script.addView(view);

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
        player.stop();
        player.clearMediaItems();
        File[] clips = getCacheDir().listFiles((dir, name) -> name.startsWith("line-"));
        if (clips != null) for (File clip : clips) clip.delete();
    }

    private void show(State next) {
        state = next;
        language.setEnabled(next != State.TUNING && next != State.ON_AIR && next != State.PAUSED);
        status.setText(switch (next) {
            case WAITING -> getString(R.string.waiting, stories.length());
            case TUNING -> getString(R.string.tuning);
            case ON_AIR -> getString(R.string.on_air);
            case PAUSED -> getString(R.string.paused);
            case FINISHED -> getString(R.string.finished);
            case PROBLEM -> getString(R.string.lost);
        });
        play.setText(switch (next) {
            case WAITING, FINISHED -> R.string.play;
            case TUNING -> R.string.cancel;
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
    protected void onDestroy() {
        stop();
        network.shutdownNow();
        player.release();
        super.onDestroy();
    }
}
