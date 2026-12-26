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
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;

/** Keeps a bulletin on air with the app closed or the screen off. It ends when the bulletin does. */
public final class PlaybackService extends Service {

    private static final String PRESS = "app.tarang.PRESS";
    private static final String STOP = "app.tarang.STOP_PLAYING";
    private static final String NEXT = "app.tarang.NEXT";
    private static final String PREVIOUS = "app.tarang.PREVIOUS";
    private static final String CHANNEL = "playing";
    private static final int NOTIFICATION = 2;
    /** Longer than any bulletin takes to write and read. */
    private static final long AWAKE_MS = 10 * 60_000;

    private static boolean running;

    private final Runnable onRadioChanged = this::sync;
    private Radio radio;
    private PowerManager.WakeLock awake;

    static boolean isRunning() {
        return running;
    }

    static void play(Context context) {
        ContextCompat.startForegroundService(context, intent(context, PRESS));
    }

    /** The big button, for places outside the app. */
    static PendingIntent press(Context context) {
        return pending(context, PRESS);
    }

    static PendingIntent stop(Context context) {
        return pending(context, STOP);
    }

    static PendingIntent next(Context context) {
        return pending(context, NEXT);
    }

    static PendingIntent previous(Context context) {
        return pending(context, PREVIOUS);
    }

    private static PendingIntent pending(Context context, String action) {
        return PendingIntent.getForegroundService(
                context, 0, intent(context, action), PendingIntent.FLAG_IMMUTABLE);
    }

    private static Intent intent(Context context, String action) {
        return new Intent(context, PlaybackService.class).setAction(action);
    }

    @Override
    public void onCreate() {
        super.onCreate();
        running = true;
        Reminder.clear(this);
        radio = Radio.get(this);
        getSystemService(NotificationManager.class).createNotificationChannel(new NotificationChannel(
                CHANNEL, getString(R.string.playing_channel), NotificationManager.IMPORTANCE_LOW));
        awake = getSystemService(PowerManager.class)
                .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "tarang:playing");
        awake.setReferenceCounted(false);
        radio.addListener(onRadioChanged);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        // Android insists on this within seconds of every start, even one that is about to stop.
        ServiceCompat.startForeground(
                this, NOTIFICATION, notification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        switch (intent.getAction()) {
            case STOP -> radio.cancel();
            case NEXT -> radio.next();
            case PREVIOUS -> radio.previous();
            default -> radio.press();
        }
        sync();
        return START_NOT_STICKY;
    }

    private void sync() {
        if (radio.isIdle()) {
            stopSelf();
            return;
        }
        if (radio.state() == Radio.State.PAUSED) {
            if (awake.isHeld()) awake.release();
        } else {
            awake.acquire(AWAKE_MS);
        }
        getSystemService(NotificationManager.class).notify(NOTIFICATION, notification());
    }

    private Notification notification() {
        int flags = PendingIntent.FLAG_IMMUTABLE;
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), flags);
        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL)
                .setSmallIcon(R.drawable.ic_tara)
                .setContentTitle(getString(R.string.app_name))
                .setContentText(radio.status())
                .setCategory(NotificationCompat.CATEGORY_TRANSPORT)
                .setOnlyAlertOnce(true)
                .setOngoing(true)
                .setContentIntent(open);
        boolean playing = radio.state() == Radio.State.ON_AIR || radio.state() == Radio.State.PAUSED;
        if (playing) builder.addAction(0, getString(radio.button()), press(this));
        return builder.addAction(0, getString(R.string.stop), stop(this)).build();
    }

    @Override
    public void onDestroy() {
        running = false;
        radio.removeListener(onRadioChanged);
        if (awake.isHeld()) awake.release();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
