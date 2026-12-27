package app.tarang;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.provider.CalendarContract;
import android.util.Log;
import android.view.View;
import android.widget.TextView;
import android.widget.Toast;
import com.google.android.material.bottomsheet.BottomSheetBehavior;
import com.google.android.material.bottomsheet.BottomSheetDialog;
import java.io.IOException;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import org.json.JSONException;

/** "Do it for me": a reply, an alarm, a calendar entry and the way there, for one message. */
final class DoSheet {

    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("EEE d MMM");
    private static final DateTimeFormatter DAY_AND_TIME = DateTimeFormatter.ofPattern("EEE d MMM, h:mm a");

    private final MainActivity host;
    private final Story story;
    private final BottomSheetDialog drawer;

    static void open(MainActivity host, Story story) {
        new DoSheet(host, story).ask();
    }

    private DoSheet(MainActivity host, Story story) {
        this.host = host;
        this.story = story;
        drawer = new BottomSheetDialog(host);
        drawer.setContentView(R.layout.do_sheet);
        drawer.getBehavior().setState(BottomSheetBehavior.STATE_EXPANDED);
        drawer.show();
    }

    /** Only this message is sent, and only because the listener asked. */
    private void ask() {
        Handler main = new Handler(Looper.getMainLooper());
        new Thread(() -> {
            Ready ready = null;
            String problem = "";
            try {
                ready = Ready.from(
                        new BulletinClient().act(story.toSend("n0", System.currentTimeMillis())), LocalDate.now());
            } catch (BulletinClient.ServerException e) {
                problem = e.getMessage();
            } catch (IOException e) {
                Log.w("Tarang", "nothing got ready", e);
                problem = host.getString(R.string.offline);
            } catch (JSONException e) {
                problem = host.getString(R.string.lost);
            }
            Ready answer = ready;
            String message = problem;
            main.post(() -> {
                if (!drawer.isShowing() || host.isDestroyed()) return;
                if (answer == null) say(message);
                else if (answer.isEmpty()) say(host.getString(R.string.do_nothing));
                else show(answer);
            });
        }).start();
    }

    private void say(String text) {
        TextView status = drawer.findViewById(R.id.do_status);
        status.setText(text);
        status.setVisibility(View.VISIBLE);
    }

    private void show(Ready ready) {
        say(host.getString(R.string.do_ready));
        if (!ready.reply().isEmpty()) {
            text(R.id.do_reply_text, ready.reply());
            button(R.id.do_reply, () -> reply(ready.reply()));
        }
        if (!ready.hasEvent()) return;
        text(R.id.do_event_text, host.getString(R.string.do_event,
                ready.title(), ready.start().format(ready.timed() ? DAY_AND_TIME : DAY)));
        LocalDateTime alarm = ready.alarm(LocalDateTime.now());
        if (alarm != null) {
            this.<TextView>find(R.id.do_alarm).setText(
                    host.getString(R.string.do_alarm, alarm.format(DAY_AND_TIME)));
            button(R.id.do_alarm, () -> setAlarm(ready, alarm));
        }
        button(R.id.do_calendar, () -> addToCalendar(ready));
        if (!ready.place().isEmpty()) {
            button(R.id.do_directions, () -> start(new Intent(
                    Intent.ACTION_VIEW, Uri.parse("geo:0,0?q=" + Uri.encode(ready.place())))));
        }
    }

    private <T extends View> T find(int id) {
        return drawer.findViewById(id);
    }

    private void text(int id, String text) {
        TextView view = find(id);
        view.setText(text);
        view.setVisibility(View.VISIBLE);
    }

    private void button(int id, Runnable action) {
        View view = find(id);
        view.setVisibility(View.VISIBLE);
        view.setOnClickListener(tapped -> action.run());
    }

    /** Opens the app the message came from, with the words filled in. The listener picks the chat. */
    private void reply(String words) {
        Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, words);
        if (!story.app().isEmpty()) {
            try {
                host.startActivity(new Intent(send).setPackage(story.app()));
                return;
            } catch (ActivityNotFoundException e) {
                // That app cannot be given text, so the listener picks another.
            }
        }
        start(Intent.createChooser(send, null));
    }

    private void setAlarm(Ready ready, LocalDateTime alarm) {
        if (Alarms.isForClock(alarm, LocalDateTime.now()) && Alarms.giveToClock(host, alarm, ready.title())) {
            alarmIsSet();
            return;
        }
        // Tara rings this one herself, which she cannot do without notifications.
        host.withNotifications(() -> {
            Alarms.keep(host, alarm, ready.title());
            alarmIsSet();
        });
    }

    private void alarmIsSet() {
        TextView button = find(R.id.do_alarm);
        button.setText(R.string.do_alarm_set);
        button.setEnabled(false);
    }

    private void addToCalendar(Ready ready) {
        long begin = ready.start().atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
        start(new Intent(Intent.ACTION_INSERT, CalendarContract.Events.CONTENT_URI)
                .putExtra(CalendarContract.Events.TITLE, ready.title())
                .putExtra(CalendarContract.Events.EVENT_LOCATION, ready.place())
                .putExtra(CalendarContract.Events.DESCRIPTION, story.sender() + ": " + story.text())
                .putExtra(CalendarContract.EXTRA_EVENT_ALL_DAY, !ready.timed())
                .putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, begin)
                .putExtra(CalendarContract.EXTRA_EVENT_END_TIME, begin + 60 * 60_000L));
    }

    private void start(Intent intent) {
        try {
            host.startActivity(intent);
        } catch (ActivityNotFoundException e) {
            Toast.makeText(host, R.string.do_no_app, Toast.LENGTH_LONG).show();
        }
    }
}
