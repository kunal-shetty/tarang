package app.tarang;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.os.Build;
import android.provider.AlarmClock;
import androidx.core.app.NotificationCompat;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Map;

/**
 * Alarms for things to do. The phone's clock app takes the ones in the next day. It cannot be given
 * a date, so Tara keeps later ones herself and rings until the listener answers.
 */
public final class Alarms extends BroadcastReceiver {

    private static final String RING = "app.tarang.RING";
    private static final String TITLE = "title";
    private static final String AT = "at";
    private static final String CHANNEL = "alarms";

    static boolean isForClock(LocalDateTime alarm, LocalDateTime now) {
        return alarm.isBefore(now.plusDays(1));
    }

    /** Whether the clock app took it. */
    static boolean giveToClock(Context context, LocalDateTime alarm, String title) {
        try {
            context.startActivity(new Intent(AlarmClock.ACTION_SET_ALARM)
                    .putExtra(AlarmClock.EXTRA_HOUR, alarm.getHour())
                    .putExtra(AlarmClock.EXTRA_MINUTES, alarm.getMinute())
                    .putExtra(AlarmClock.EXTRA_MESSAGE, title)
                    .putExtra(AlarmClock.EXTRA_SKIP_UI, true));
            return true;
        } catch (ActivityNotFoundException | SecurityException e) {
            return false;
        }
    }

    /** Remembers the alarm and sets it. */
    static void keep(Context context, LocalDateTime alarm, String title) {
        long at = alarm.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
        saved(context).edit().putString(at + "\n" + title, title).apply();
        set(context, at, title);
    }

    /** Android forgets alarms when the phone restarts or the app is updated. */
    static void setAgain(Context context) {
        long now = System.currentTimeMillis();
        SharedPreferences.Editor edit = saved(context).edit();
        for (Map.Entry<String, ?> entry : saved(context).getAll().entrySet()) {
            long at = Long.parseLong(entry.getKey().split("\n", 2)[0]);
            // One that was missed while the phone was off rings now, unless it is a day late.
            if (now - at > 24 * 60 * 60_000L) edit.remove(entry.getKey());
            else set(context, at, (String) entry.getValue());
        }
        edit.apply();
    }

    private static SharedPreferences saved(Context context) {
        return context.getSharedPreferences("alarms", Context.MODE_PRIVATE);
    }

    private static void set(Context context, long at, String title) {
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        PendingIntent ring = PendingIntent.getBroadcast(context, id(at, title),
                new Intent(context, Alarms.class).setAction(RING).putExtra(TITLE, title).putExtra(AT, at),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        if (Build.VERSION.SDK_INT >= 31 && !alarms.canScheduleExactAlarms()) {
            // A few minutes late is better than not at all.
            alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, ring);
        } else {
            alarms.setAlarmClock(new AlarmManager.AlarmClockInfo(at, open(context)), ring);
        }
    }

    private static int id(long at, String title) {
        return (at + title).hashCode();
    }

    private static PendingIntent open(Context context) {
        return PendingIntent.getActivity(
                context, 0, new Intent(context, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        if (!RING.equals(intent.getAction())) return;
        String title = intent.getStringExtra(TITLE);
        long at = intent.getLongExtra(AT, 0);
        saved(context).edit().remove(at + "\n" + title).apply();
        NotificationManager notifications = context.getSystemService(NotificationManager.class);
        NotificationChannel channel = new NotificationChannel(
                CHANNEL, context.getString(R.string.alarm_channel), NotificationManager.IMPORTANCE_HIGH);
        channel.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM),
                new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());
        channel.enableVibration(true);
        notifications.createNotificationChannel(channel);
        Notification ringing = new NotificationCompat.Builder(context, CHANNEL)
                .setSmallIcon(R.drawable.ic_tara)
                .setContentTitle(title)
                .setContentText(context.getString(R.string.alarm_text))
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setAutoCancel(true)
                .setContentIntent(open(context))
                .build();
        // Rings until it is tapped or swiped away.
        ringing.flags |= Notification.FLAG_INSISTENT;
        notifications.notify(id(at, title), ringing);
    }
}
