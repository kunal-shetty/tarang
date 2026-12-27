package app.tarang;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import androidx.core.app.NotificationCompat;
import java.time.LocalTime;
import java.time.ZonedDateTime;

/** Once a day, at the time the listener picked, says that the news is ready. */
public final class Reminder extends BroadcastReceiver {

    private static final String REMIND = "app.tarang.REMIND";
    private static final String CHANNEL = "daily";
    private static final int NOTIFICATION = 3;

    /** Sets the next reminder, or clears it if the listener wants none. */
    static void schedule(Context context) {
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        PendingIntent alarm = PendingIntent.getBroadcast(
                context, 0, new Intent(context, Reminder.class).setAction(REMIND), PendingIntent.FLAG_IMMUTABLE);
        alarms.cancel(alarm);
        int hour = Listener.REMINDER_HOURS[new Listener(context).reminder()];
        if (hour < 0) return;
        // A few minutes late is fine for a radio, and needs no special permission.
        alarms.setAndAllowWhileIdle(
                AlarmManager.RTC_WAKEUP, next(ZonedDateTime.now(), hour).toInstant().toEpochMilli(), alarm);
    }

    static ZonedDateTime next(ZonedDateTime now, int hour) {
        ZonedDateTime today = now.with(LocalTime.of(hour, 0));
        return today.isAfter(now) ? today : today.plusDays(1);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        // Android forgets alarms when the phone restarts or the app is updated, so this sets it again.
        if (REMIND.equals(intent.getAction())) remind(context);
        else Alarms.setAgain(context);
        schedule(context);
    }

    private static void remind(Context context) {
        Radio radio = Radio.get(context);
        // Nothing to hear, or she is already on air.
        if (!radio.isIdle() || radio.stories().isEmpty()) return;
        NotificationManager notifications = context.getSystemService(NotificationManager.class);
        notifications.createNotificationChannel(new NotificationChannel(
                CHANNEL, context.getString(R.string.reminder_channel), NotificationManager.IMPORTANCE_DEFAULT));
        String name = new Listener(context).name();
        notifications.notify(NOTIFICATION, new NotificationCompat.Builder(context, CHANNEL)
                .setSmallIcon(R.drawable.ic_tara)
                .setContentTitle(name.isEmpty()
                        ? context.getString(R.string.reminder_title)
                        : context.getString(R.string.reminder_title_named, name))
                .setContentText(radio.waiting())
                .setAutoCancel(true)
                .setContentIntent(PendingIntent.getActivity(
                        context, 0, new Intent(context, MainActivity.class), PendingIntent.FLAG_IMMUTABLE))
                .addAction(0, context.getString(R.string.play), PlaybackService.press(context))
                .build());
    }

    /** She is on air, so there is nothing left to remind about. */
    static void clear(Context context) {
        context.getSystemService(NotificationManager.class).cancel(NOTIFICATION);
    }
}
