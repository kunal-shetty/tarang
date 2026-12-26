package app.tarang;

import android.content.Context;
import android.content.SharedPreferences;
import java.time.LocalTime;

/** What the listener told Tara about themselves. It never leaves the phone. */
final class Listener {

    /** For each entry of R.array.reminder_times, the hour it stands for. The first is no reminder. */
    static final int[] REMINDER_HOURS = {-1, 8, 13, 19, 22};

    private final SharedPreferences settings;

    Listener(Context context) {
        settings = context.getSharedPreferences("listener", Context.MODE_PRIVATE);
    }

    boolean isWelcomed() {
        return settings.getBoolean("welcomed", false);
    }

    void setWelcomed() {
        settings.edit().putBoolean("welcomed", true).apply();
    }

    String name() {
        return settings.getString("name", "");
    }

    void setName(String name) {
        settings.edit().putString("name", name.trim()).apply();
    }

    /** An index into REMINDER_HOURS. */
    int reminder() {
        int saved = settings.getInt("reminder", 0);
        return saved < REMINDER_HOURS.length ? saved : 0;
    }

    void setReminder(int index) {
        settings.edit().putInt("reminder", index).apply();
    }

    String greeting(Context context) {
        int hour = LocalTime.now().getHour();
        String hello = context.getString(hour >= 4 && hour < 12
                ? R.string.morning
                : hour >= 12 && hour < 17 ? R.string.afternoon : R.string.evening);
        return name().isEmpty()
                ? context.getString(R.string.greeting_plain, hello)
                : context.getString(R.string.greeting, hello, name());
    }
}
