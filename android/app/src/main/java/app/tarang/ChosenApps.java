package app.tarang;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.provider.Settings;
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
        if (on) return;
        TaskStore.get(context).removeIf(task -> task.app().equals(app));
        StoryStore.get(context).removeIf(story -> story.app().equals(app));
    }

    boolean hasAccess() {
        return NotificationManagerCompat.getEnabledListenerPackages(context).contains(context.getPackageName());
    }

    /** Real news replaces the made-up sample once Tara may read at least one app. */
    boolean isReading() {
        return hasAccess() && !all().isEmpty();
    }

    /** Android's own page for letting Tara read notifications. */
    static Intent accessSettings(Context context) {
        if (Build.VERSION.SDK_INT >= 30) {
            Intent own = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS).putExtra(
                    Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME,
                    new ComponentName(context, NotificationReader.class).flattenToString());
            if (own.resolveActivity(context.getPackageManager()) != null) return own;
        }
        return new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
    }
}
