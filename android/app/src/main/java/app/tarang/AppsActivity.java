package app.tarang;

import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.ListView;
import android.widget.TextView;
import androidx.appcompat.app.AppCompatActivity;
import com.google.android.material.materialswitch.MaterialSwitch;
import java.util.List;

/** Where the listener chooses which apps Tara may read. */
public final class AppsActivity extends AppCompatActivity {

    private ChosenApps chosen;
    private TextView access;
    private View restricted;
    private Button allow;

    @Override
    protected void onCreate(Bundle saved) {
        Edges.enable(this);
        super.onCreate(saved);
        setContentView(R.layout.activity_apps);
        chosen = new ChosenApps(this);
        ListView list = findViewById(R.id.apps);
        Edges.pad(list);
        View header = getLayoutInflater().inflate(R.layout.apps_header, list, false);
        access = header.findViewById(R.id.access);
        restricted = header.findViewById(R.id.restricted);
        allow = header.findViewById(R.id.allow);
        allow.setOnClickListener(view -> startActivity(ChosenApps.accessSettings(this)));
        header.findViewById(R.id.back).setOnClickListener(view -> finish());
        list.addHeaderView(header, null, false);
        ArrayAdapter<InstalledApps.App> rows = new ArrayAdapter<>(this, 0) {
            @Override
            public View getView(int position, View old, ViewGroup parent) {
                MaterialSwitch row = (MaterialSwitch) (old != null
                        ? old
                        : getLayoutInflater().inflate(R.layout.app_row, parent, false));
                InstalledApps.show(row, getItem(position), chosen);
                return row;
            }
        };
        list.setAdapter(rows);
        new Thread(() -> {
            List<InstalledApps.App> apps = InstalledApps.all(getApplicationContext());
            runOnUiThread(() -> rows.addAll(apps));
        }).start();
    }

    @Override
    protected void onResume() {
        super.onResume();
        boolean allowed = chosen.hasAccess();
        access.setText(allowed ? R.string.access_on : R.string.access_off);
        restricted.setVisibility(allowed ? View.GONE : View.VISIBLE);
        allow.setText(allowed ? R.string.access_change : R.string.access_allow);
    }
}
