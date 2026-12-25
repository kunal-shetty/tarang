package app.tarang;

import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import androidx.core.app.NotificationManagerCompat;
import java.util.HashSet;
import java.util.Set;

/** The apps the listener lets Tara read. Every app starts off. */
final class ChosenApps {

    private static final String KEY = "apps";

    private final Context context;
    private final SharedPreferences settings;

    ChosenApps(Context context) {
        this.context = context.getApplicationContext();
        settings = context.getSharedPreferences("apps", Context.MODE_PRIVATE);
    }

    boolean contains(String app) {
        return all().contains(app);
    }

    Set<String> all() {
        return new HashSet<>(settings.getStringSet(KEY, Set.of()));
    }

    void set(String app, boolean on) {
        Set<String> apps = all();
        if (on) apps.add(app);
        else apps.remove(app);
        settings.edit().putStringSet(KEY, apps).apply();
        // Switching an app off also forgets what it said.
        if (!on) StoryStore.get(context).removeIf(story -> story.app().equals(app));
    }

    boolean hasAccess() {
        return NotificationManagerCompat.getEnabledListenerPackages(context).contains(context.getPackageName());
    }

    /** Real news replaces the made-up sample once Tara may read at least one app. */
    boolean isReading() {
        return hasAccess() && !all().isEmpty();
    }

    static ComponentName reader(Context context) {
        return new ComponentName(context, NotificationReader.class);
    }
}
