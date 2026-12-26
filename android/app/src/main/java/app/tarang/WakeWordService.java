package app.tarang;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.IBinder;
import android.os.PowerManager;
import android.util.Log;
import android.widget.Toast;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import java.io.IOException;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import org.vosk.Model;
import org.vosk.Recognizer;
import org.vosk.android.RecognitionListener;
import org.vosk.android.SpeechService;
import org.vosk.android.StorageService;

/**
 * Waits for the word "Tara". Vosk listens on the phone itself: this sound is never saved or sent.
 * It runs only after the listener turns it on, with a notification for as long as it is on.
 */
public final class WakeWordService extends Service implements RecognitionListener {

    private static final String TAG = "Tarang";
    private static final String STOP = "app.tarang.STOP";
    private static final String CHANNEL = "wake";
    private static final int NOTIFICATION = 1;
    private static final float SAMPLE_RATE = 16_000f;
    /** Similar words give Vosk something else to match, so they are not taken for her name. */
    private static final String WORDS =
            "[\"tara\", \"star\", \"tower\", \"target\", \"sarah\", \"data\", \"[unk]\"]";
    private static final double SURE = 0.9;
    /** Covers one request and its answer with the screen off. */
    private static final long AWAKE_MS = 3 * 60_000;

    private static boolean running;

    private final Runnable onRadioChanged = this::sync;
    private Radio radio;
    private PowerManager.WakeLock awake;
    private Model model;
    private Recognizer recognizer;
    private SpeechService speech;

    static boolean isRunning() {
        return running;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        running = true;
        radio = Radio.get(this);
        awake = getSystemService(PowerManager.class)
                .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "tarang:answer");
        awake.setReferenceCounted(false);
        radio.addListener(onRadioChanged);
        // Tells the screen that the switch is on.
        radio.refresh();
        StorageService.unpack(this, "wake-model", "wake-model", this::onModelReady, this::onModelFailed);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && STOP.equals(intent.getAction())) {
            stopSelf();
            return START_NOT_STICKY;
        }
        ServiceCompat.startForeground(
                this, NOTIFICATION, notification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE);
        // Android does not let a service restarted in the background use the microphone.
        return START_NOT_STICKY;
    }

    private Notification notification() {
        getSystemService(NotificationManager.class).createNotificationChannel(new NotificationChannel(
                CHANNEL, getString(R.string.wake_channel), NotificationManager.IMPORTANCE_LOW));
        int flags = PendingIntent.FLAG_IMMUTABLE;
        return new NotificationCompat.Builder(this, CHANNEL)
                .setSmallIcon(R.drawable.ic_tara)
                .setContentTitle(getString(R.string.wake_title))
                .setContentText(getString(R.string.wake_text))
                .setOngoing(true)
                .setContentIntent(PendingIntent.getActivity(
                        this, 0, new Intent(this, MainActivity.class), flags))
                .addAction(0, getString(R.string.wake_stop), PendingIntent.getService(
                        this, 0, new Intent(this, WakeWordService.class).setAction(STOP), flags))
                .build();
    }

    private void onModelReady(Model ready) {
        if (!running) {
            ready.close();
            return;
        }
        model = ready;
        sync();
    }

    private void onModelFailed(IOException e) {
        Log.w(TAG, "wake word failed", e);
        Toast.makeText(this, R.string.wake_failed, Toast.LENGTH_LONG).show();
        stopSelf();
    }

    /** Listens for her name only while she is idle, so she never wakes herself. */
    private void sync() {
        if (model == null) return;
        if (!radio.isIdle()) {
            stopListening();
            return;
        }
        if (awake.isHeld()) awake.release();
        if (speech != null) return;
        try {
            recognizer = new Recognizer(model, SAMPLE_RATE, WORDS);
            recognizer.setWords(true);
            speech = new SpeechService(recognizer, SAMPLE_RATE);
            speech.startListening(this);
        } catch (IOException e) {
            stopListening();
            onModelFailed(e);
        }
    }

    private void stopListening() {
        if (speech != null) {
            speech.stop();
            speech.shutdown();
            speech = null;
        }
        if (recognizer != null) {
            recognizer.close();
            recognizer = null;
        }
    }

    @Override
    public void onResult(String hypothesis) {
        if (speech == null || !hasName(hypothesis)) return;
        Log.d(TAG, "woken");
        awake.acquire(AWAKE_MS);
        // Give the microphone back before she records the request.
        stopListening();
        radio.wake();
    }

    private static boolean hasName(String hypothesis) {
        try {
            JSONArray words = new JSONObject(hypothesis).optJSONArray("result");
            for (int i = 0; words != null && i < words.length(); i++) {
                JSONObject word = words.getJSONObject(i);
                if (word.getString("word").equals("tara") && word.getDouble("conf") >= SURE) return true;
            }
        } catch (JSONException e) {
            Log.w(TAG, "unreadable wake word result", e);
        }
        return false;
    }

    @Override
    public void onPartialResult(String hypothesis) {}

    @Override
    public void onFinalResult(String hypothesis) {}

    @Override
    public void onTimeout() {}

    @Override
    public void onError(Exception e) {
        if (speech != null) onModelFailed(new IOException(e));
    }

    @Override
    public void onDestroy() {
        running = false;
        radio.removeListener(onRadioChanged);
        stopListening();
        if (model != null) model.close();
        if (awake.isHeld()) awake.release();
        // Tells the screen that the switch is off.
        radio.refresh();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    static Intent intent(Context context) {
        return new Intent(context, WakeWordService.class);
    }
}
