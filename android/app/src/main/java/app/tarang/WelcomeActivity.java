package app.tarang;

import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.view.inputmethod.InputMethodManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.appcompat.app.AppCompatActivity;
import com.google.android.material.materialswitch.MaterialSwitch;
import com.google.android.material.progressindicator.LinearProgressIndicator;

/** Tara introduces herself, and gets to know the listener. Every step can be skipped. */
public final class WelcomeActivity extends AppCompatActivity {

    private enum Step { HELLO, NAME, LANGUAGE, TIME, APPS, ACCESS }

    private final ActivityResultLauncher<String> askNotifications = registerForActivityResult(
            new ActivityResultContracts.RequestPermission(), granted -> go(1));
    private final OnBackPressedCallback stepBack = new OnBackPressedCallback(false) {
        @Override
        public void handleOnBackPressed() {
            go(-1);
        }
    };
    private Radio radio;
    private Listener listener;
    private ChosenApps chosen;
    private Step step = Step.HELLO;

    private TaraView tara;
    private TextView title;
    private TextView text;
    private EditText name;
    private LinearLayout choices;
    private Button next;
    private Button skip;

    @Override
    protected void onCreate(Bundle saved) {
        Edges.enable(this);
        super.onCreate(saved);
        setContentView(R.layout.activity_welcome);
        Edges.pad(findViewById(R.id.root));
        radio = Radio.get(this);
        listener = new Listener(this);
        chosen = new ChosenApps(this);
        tara = findViewById(R.id.tara);
        title = findViewById(R.id.title);
        text = findViewById(R.id.text);
        name = findViewById(R.id.name);
        choices = findViewById(R.id.choices);
        next = findViewById(R.id.next);
        skip = findViewById(R.id.skip);
        name.setText(listener.name());
        name.setOnEditorActionListener((view, action, event) -> {
            onNext();
            return true;
        });
        findViewById(R.id.back).setOnClickListener(view -> go(-1));
        next.setOnClickListener(view -> onNext());
        skip.setOnClickListener(view -> go(1));
        getOnBackPressedDispatcher().addCallback(this, stepBack);
        if (saved != null) step = Step.values()[saved.getInt("step")];
        draw();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        out.putInt("step", step.ordinal());
    }

    @Override
    protected void onResume() {
        super.onResume();
        // Back from Android's settings, where the switch may have changed.
        if (step == Step.ACCESS) draw();
    }

    private void onNext() {
        switch (step) {
            case NAME -> {
                listener.setName(name.getText().toString());
                go(1);
            }
            case TIME -> {
                Reminder.schedule(this);
                if (listener.reminder() > 0 && !MainActivity.mayNotify(this)) {
                    askNotifications.launch(android.Manifest.permission.POST_NOTIFICATIONS);
                } else {
                    go(1);
                }
            }
            case ACCESS -> {
                if (chosen.hasAccess()) go(1);
                else startActivity(ChosenApps.accessSettings(this));
            }
            default -> go(1);
        }
    }

    private void go(int by) {
        int to = step.ordinal() + by;
        // With no apps chosen there is nothing for Android to allow.
        boolean done = to == Step.values().length
                || (to == Step.ACCESS.ordinal() && chosen.all().isEmpty());
        if (done) {
            finishWelcome();
            return;
        }
        if (to < 0) return;
        step = Step.values()[to];
        getSystemService(InputMethodManager.class).hideSoftInputFromWindow(name.getWindowToken(), 0);
        draw();
        findViewById(R.id.scroll).scrollTo(0, 0);
        View page = findViewById(R.id.step);
        page.setAlpha(0);
        page.setTranslationX(by * 60 * getResources().getDisplayMetrics().density);
        page.animate().alpha(1).translationX(0).setDuration(260);
        tara.hop();
    }

    private void finishWelcome() {
        listener.setWelcomed();
        radio.refresh();
        startActivity(new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP));
        finish();
    }

    private void draw() {
        boolean hello = step == Step.HELLO;
        stepBack.setEnabled(!hello);
        findViewById(R.id.back).setVisibility(hello ? View.INVISIBLE : View.VISIBLE);
        LinearProgressIndicator progress = findViewById(R.id.progress);
        progress.setProgressCompat(100 * (step.ordinal() + 1) / Step.values().length, true);
        // She makes room when there is a list to read.
        int height = hello ? 320 : step == Step.ACCESS ? 220 : 150;
        tara.getLayoutParams().height = Math.round(height * getResources().getDisplayMetrics().density);
        tara.requestLayout();
        name.setVisibility(step == Step.NAME ? View.VISIBLE : View.GONE);
        choices.removeAllViews();
        next.setText(hello ? R.string.welcome_start : R.string.next);
        skip.setText(R.string.skip);
        skip.setVisibility(step == Step.NAME || step == Step.APPS ? View.VISIBLE : View.GONE);
        switch (step) {
            case HELLO -> say(R.string.welcome_title, R.string.welcome_text);
            case NAME -> say(R.string.name_ask, R.string.name_text);
            case LANGUAGE -> drawLanguages();
            case TIME -> drawTimes();
            case APPS -> drawApps();
            case ACCESS -> drawAccess();
        }
    }

    private void say(int what, int more) {
        title.setText(what);
        text.setText(more);
    }

    private void drawLanguages() {
        String called = listener.name();
        title.setText(called.isEmpty()
                ? getString(R.string.language_ask)
                : getString(R.string.language_ask_named, called));
        // She answers in whichever language is chosen.
        text.setText(Radio.HELLOS[radio.language()]);
        Picker.fill(choices, Radio.LANGUAGE_NAMES, 3, radio.language(), index -> {
            radio.setLanguage(index);
            drawLanguages();
            tara.hop();
        });
    }

    private void drawTimes() {
        say(R.string.time_ask, R.string.time_text);
        Picker.fill(choices, getResources().getStringArray(R.array.reminder_times), 1, listener.reminder(), index -> {
            listener.setReminder(index);
            drawTimes();
            tara.hop();
        });
    }

    private void drawApps() {
        say(R.string.apps_ask, R.string.apps_text);
        for (InstalledApps.App app : InstalledApps.suggested(this, chosen)) {
            MaterialSwitch row = (MaterialSwitch) getLayoutInflater().inflate(R.layout.app_row, choices, false);
            row.setPadding(0, 0, 0, 0);
            InstalledApps.show(row, app, chosen);
            choices.addView(row);
        }
        TextView more = (TextView) getLayoutInflater().inflate(R.layout.script_line, choices, false);
        more.setText(R.string.apps_all);
        more.setPadding(0, more.getPaddingTop(), 0, 0);
        choices.addView(more);
        skip.setText(R.string.later);
    }

    private void drawAccess() {
        boolean allowed = chosen.hasAccess();
        say(R.string.access_ask, allowed ? R.string.access_done : R.string.access_text);
        next.setText(allowed ? R.string.start_listening : R.string.access_allow);
        skip.setText(R.string.later);
        skip.setVisibility(allowed ? View.GONE : View.VISIBLE);
        if (allowed) return;
        TextView help = (TextView) getLayoutInflater().inflate(R.layout.script_line, choices, false);
        help.setText(R.string.restricted);
        help.setPadding(0, help.getPaddingTop(), 0, 0);
        help.setTextColor(getColor(R.color.soft));
        choices.addView(help);
    }
}
