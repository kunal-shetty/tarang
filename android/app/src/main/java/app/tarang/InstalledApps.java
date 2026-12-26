package app.tarang;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.drawable.Drawable;
import com.google.android.material.materialswitch.MaterialSwitch;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.function.Predicate;

/** The apps on this phone that have an icon in the launcher. */
final class InstalledApps {

    record App(String name, String label, Drawable icon, boolean blocked) {}

    /** Where most people's messages arrive. The welcome offers these first. */
    private static final Set<String> COMMON = Set.of(
            "com.whatsapp", "com.whatsapp.w4b", "org.telegram.messenger", "org.thoughtcrime.securesms",
            "com.google.android.gm", "com.microsoft.office.outlook", "com.google.android.calendar",
            "com.instagram.android", "com.facebook.orca", "com.snapchat.android", "com.discord",
            "com.linkedin.android", "com.Slack", "com.microsoft.teams");

    /** Blocked ones come last, so it is clear why they are off. Slow, so call it off the main thread. */
    static List<App> all(Context context) {
        return find(context, name -> true);
    }

    /** Icons take long to load, so `wanted` is asked first. */
    private static List<App> find(Context context, Predicate<String> wanted) {
        PackageManager packages = context.getPackageManager();
        Intent launcher = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        List<App> apps = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (ResolveInfo found : packages.queryIntentActivities(launcher, 0)) {
            String name = found.activityInfo.packageName;
            if (name.equals(context.getPackageName()) || !wanted.test(name) || !seen.add(name)) continue;
            String label = found.activityInfo.applicationInfo.loadLabel(packages).toString();
            apps.add(new App(name, label, found.loadIcon(packages), PrivacyFilter.isBlockedApp(name, label)));
        }
        apps.sort((a, b) -> a.blocked() != b.blocked()
                ? Boolean.compare(a.blocked(), b.blocked())
                : a.label().compareToIgnoreCase(b.label()));
        return apps;
    }

    /** The common ones, and any the listener has already turned on. */
    static List<App> suggested(Context context, ChosenApps chosen) {
        Set<String> on = chosen.all();
        List<App> apps = find(context, name -> COMMON.contains(name) || on.contains(name));
        apps.removeIf(App::blocked);
        return apps;
    }

    static void show(MaterialSwitch row, App app, ChosenApps chosen) {
        row.setOnCheckedChangeListener(null);
        row.setText(app.blocked() ? row.getContext().getString(R.string.app_blocked, app.label()) : app.label());
        row.setEnabled(!app.blocked());
        row.setChecked(!app.blocked() && chosen.contains(app.name()));
        int size = row.getResources().getDimensionPixelSize(R.dimen.app_icon);
        app.icon().setBounds(0, 0, size, size);
        row.setCompoundDrawablesRelative(app.icon(), null, null, null);
        row.setOnCheckedChangeListener((button, on) -> {
            chosen.set(app.name(), on);
            if (on) NotificationReader.rescan();
        });
    }

    private InstalledApps() {}
}
