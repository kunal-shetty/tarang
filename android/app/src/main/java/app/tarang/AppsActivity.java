package app.tarang;

import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.drawable.Drawable;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.view.ViewGroup;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.ListView;
import android.widget.TextView;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.google.android.material.materialswitch.MaterialSwitch;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** Where the listener chooses which apps Tara may read. */
public final class AppsActivity extends AppCompatActivity {

    private record App(String name, String label, Drawable icon, boolean blocked) {}

    private ChosenApps chosen;
    private TextView access;
    private Button allow;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        setContentView(R.layout.activity_apps);
        chosen = new ChosenApps(this);
        ListView list = findViewById(R.id.apps);
        ViewCompat.setOnApplyWindowInsetsListener(list, (view, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars());
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            return insets;
        });
        View header = getLayoutInflater().inflate(R.layout.apps_header, list, false);
        access = header.findViewById(R.id.access);
        allow = header.findViewById(R.id.allow);
        allow.setOnClickListener(view -> openAccessSettings());
        list.addHeaderView(header, null, false);
        list.setAdapter(new ArrayAdapter<App>(this, 0, installed()) {
            @Override
            public View getView(int position, View old, ViewGroup parent) {
                MaterialSwitch row = (MaterialSwitch) (old != null
                        ? old
                        : getLayoutInflater().inflate(R.layout.app_row, parent, false));
                show(row, getItem(position));
                return row;
            }
        });
    }

    @Override
    protected void onResume() {
        super.onResume();
        boolean allowed = chosen.hasAccess();
        access.setText(allowed ? R.string.access_on : R.string.access_off);
        allow.setText(allowed ? R.string.access_change : R.string.access_allow);
    }

    private void show(MaterialSwitch row, App app) {
        row.setOnCheckedChangeListener(null);
        row.setText(app.blocked() ? getString(R.string.app_blocked, app.label()) : app.label());
        row.setEnabled(!app.blocked());
        row.setChecked(!app.blocked() && chosen.contains(app.name()));
        int size = getResources().getDimensionPixelSize(R.dimen.app_icon);
        app.icon().setBounds(0, 0, size, size);
        row.setCompoundDrawablesRelative(app.icon(), null, null, null);
        row.setOnCheckedChangeListener((button, on) -> {
            chosen.set(app.name(), on);
            if (on) NotificationReader.rescan();
        });
    }

    /** Apps with an icon in the launcher. Blocked ones are shown last, so it is clear why they are off. */
    private List<App> installed() {
        PackageManager packages = getPackageManager();
        Intent launcher = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        List<App> apps = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (ResolveInfo found : packages.queryIntentActivities(launcher, 0)) {
            String name = found.activityInfo.packageName;
            if (name.equals(getPackageName()) || !seen.add(name)) continue;
            String label = found.activityInfo.applicationInfo.loadLabel(packages).toString();
            apps.add(new App(name, label, found.loadIcon(packages), PrivacyFilter.isBlockedApp(name, label)));
        }
        apps.sort((a, b) -> a.blocked() != b.blocked()
                ? Boolean.compare(a.blocked(), b.blocked())
                : a.label().compareToIgnoreCase(b.label()));
        return apps;
    }

    private void openAccessSettings() {
        Intent all = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
        if (Build.VERSION.SDK_INT >= 30) {
            Intent own = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS).putExtra(
                    Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME,
                    ChosenApps.reader(this).flattenToString());
            if (own.resolveActivity(getPackageManager()) != null) {
                startActivity(own);
                return;
            }
        }
        startActivity(all);
    }
}
