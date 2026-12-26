package app.tarang;

import android.content.Intent;
import android.view.WindowManager;
import android.widget.TextView;
import com.google.android.material.bottomsheet.BottomSheetDialog;

/** The listener's own settings. */
public final class YouScreen extends Screen {

    private Listener listener;
    private ChosenApps chosen;

    public YouScreen() {
        super(R.layout.screen_you);
    }

    @Override
    void ready() {
        listener = new Listener(requireContext());
        chosen = new ChosenApps(requireContext());
        onTap(R.id.name, this::editName);
        onTap(R.id.language, () -> {
            // A bulletin on air keeps the language it began in.
            if (radio.isIdle()) host().pickLanguage();
        });
        onTap(R.id.reminder, () -> Picker.open(requireContext(), R.string.time_ask,
                getResources().getStringArray(R.array.reminder_times), 1, listener.reminder(), host()::setReminder));
        onTap(R.id.apps, () -> startActivity(new Intent(requireContext(), AppsActivity.class)));
        onTap(R.id.access, () -> startActivity(ChosenApps.accessSettings(requireContext())));
        onTap(R.id.again, () -> startActivity(new Intent(requireContext(), WelcomeActivity.class)));
        row(R.id.again, R.drawable.ic_replay, getString(R.string.again_row), getString(R.string.again_text));
    }

    @Override
    void draw() {
        String name = listener.name();
        int apps = chosen.all().size();
        this.<TextView>find(R.id.title).setText(
                name.isEmpty() ? getString(R.string.you_title) : getString(R.string.you_title_named, name));
        row(R.id.name, R.drawable.ic_person, getString(R.string.name_row),
                name.isEmpty() ? getString(R.string.name_none) : name);
        row(R.id.language, R.drawable.ic_language, getString(R.string.language_row),
                Radio.LANGUAGE_NAMES[radio.language()]);
        enable(R.id.language, radio.isIdle());
        row(R.id.reminder, R.drawable.ic_bell, getString(R.string.reminder_row),
                getResources().getStringArray(R.array.reminder_times)[listener.reminder()]);
        row(R.id.apps, R.drawable.ic_apps, getString(R.string.apps_title), apps == 0
                ? getString(R.string.apps_none)
                : getResources().getQuantityString(R.plurals.apps_count, apps, apps));
        row(R.id.access, R.drawable.ic_lock, getString(R.string.access_row),
                getString(chosen.hasAccess() ? R.string.access_row_on : R.string.access_row_off));
    }

    private void editName() {
        BottomSheetDialog drawer = new BottomSheetDialog(requireContext());
        drawer.setContentView(R.layout.name_sheet);
        TextView field = drawer.findViewById(R.id.name_field);
        field.setText(listener.name());
        Runnable save = () -> {
            listener.setName(field.getText().toString());
            drawer.dismiss();
            draw();
        };
        field.setOnEditorActionListener((view, action, event) -> {
            save.run();
            return true;
        });
        drawer.findViewById(R.id.name_save).setOnClickListener(view -> save.run());
        drawer.getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        drawer.show();
    }
}
