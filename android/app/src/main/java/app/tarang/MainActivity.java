package app.tarang;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.widget.AdapterView;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.Spinner;
import android.widget.TextView;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.PickVisualMediaRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.ContextCompat;
import androidx.core.content.IntentCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.google.android.material.materialswitch.MaterialSwitch;

/** The radio on screen, and the place where things shared from other apps arrive. */
public final class MainActivity extends AppCompatActivity {

    /** In the same order as Radio.LANGUAGES. */
    private static final String[] LANGUAGE_NAMES = {
        "Hinglish", "हिन्दी", "मराठी", "English", "ગુજરાતી", "বাংলা",
        "தமிழ்", "తెలుగు", "ಕನ್ನಡ", "മലയാളം", "ਪੰਜਾਬੀ", "ଓଡ଼ିଆ"
    };

    private Radio radio;
    private final Runnable onRadioChanged = this::render;
    private final ActivityResultLauncher<String[]> askPermission = registerForActivityResult(
            new ActivityResultContracts.RequestMultiplePermissions(), granted -> onPermissionAnswered());
    private final ActivityResultLauncher<PickVisualMediaRequest> pickPhoto = registerForActivityResult(
            new ActivityResultContracts.PickVisualMedia(), photo -> {
                if (photo != null) radio.sharePhoto(photo);
            });

    private Runnable afterPermission;
    private TextView status;
    private Button play;
    private Button ask;
    private Button tell;
    private Button showPhoto;
    private MaterialSwitch wake;
    private Spinner language;
    private LinearLayout script;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        setContentView(R.layout.activity_main);
        radio = Radio.get(this);
        status = findViewById(R.id.status);
        play = findViewById(R.id.play);
        ask = findViewById(R.id.ask);
        tell = findViewById(R.id.tell);
        showPhoto = findViewById(R.id.show_photo);
        wake = findViewById(R.id.wake);
        language = findViewById(R.id.language);
        script = findViewById(R.id.script);
        ViewCompat.setOnApplyWindowInsetsListener(findViewById(R.id.root), (view, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars());
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            return insets;
        });
        language.setAdapter(new ArrayAdapter<>(
                this, android.R.layout.simple_spinner_dropdown_item, LANGUAGE_NAMES));
        language.setSelection(radio.language());
        language.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() {
            @Override
            public void onItemSelected(AdapterView<?> parent, View view, int position, long id) {
                radio.setLanguage(position);
            }

            @Override
            public void onNothingSelected(AdapterView<?> parent) {}
        });
        play.setOnClickListener(view -> radio.press());
        ask.setOnClickListener(view -> withMicrophone(() -> radio.listen(false)));
        tell.setOnClickListener(view -> withMicrophone(() -> radio.listen(true)));
        showPhoto.setOnClickListener(view -> pickPhoto.launch(new PickVisualMediaRequest.Builder()
                .setMediaType(ActivityResultContracts.PickVisualMedia.ImageOnly.INSTANCE)
                .build()));
        findViewById(R.id.choose_apps).setOnClickListener(
                view -> startActivity(new Intent(this, AppsActivity.class)));
        wake.setOnClickListener(view -> onWakeTapped());
        radio.addListener(onRadioChanged);
        render();
        if (saved == null) receive(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        receive(intent);
    }

    /** "Share to Tara": text or a photo from any app. */
    private void receive(Intent intent) {
        // Reopening from the recent apps list delivers the old share again.
        boolean old = (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0;
        if (old || !Intent.ACTION_SEND.equals(intent.getAction())) return;
        String type = intent.getType();
        if (type != null && type.startsWith("image/")) {
            Uri photo = IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri.class);
            // Only what another app offers through its provider, never a path to a file.
            if (photo != null && "content".equals(photo.getScheme())) radio.sharePhoto(photo);
            return;
        }
        CharSequence text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
        String subject = intent.getStringExtra(Intent.EXTRA_SUBJECT);
        String body = text == null ? "" : text.toString();
        radio.shareText(subject == null || body.contains(subject) ? body : subject + "\n" + body);
    }

    private void withMicrophone(Runnable action, String... alsoAsk) {
        if (hasMicrophone()) {
            action.run();
            return;
        }
        afterPermission = action;
        String[] permissions = new String[alsoAsk.length + 1];
        permissions[0] = Manifest.permission.RECORD_AUDIO;
        System.arraycopy(alsoAsk, 0, permissions, 1, alsoAsk.length);
        askPermission.launch(permissions);
    }

    private boolean hasMicrophone() {
        return checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
    }

    private void onPermissionAnswered() {
        Runnable action = afterPermission;
        afterPermission = null;
        if (hasMicrophone() && action != null) {
            action.run();
            return;
        }
        render();
        status.setText(R.string.needs_mic);
    }

    private void onWakeTapped() {
        if (!wake.isChecked()) {
            stopService(WakeWordService.intent(this));
            return;
        }
        String[] notifications = Build.VERSION.SDK_INT >= 33
                ? new String[] {Manifest.permission.POST_NOTIFICATIONS}
                : new String[0];
        withMicrophone(() -> {
            ContextCompat.startForegroundService(this, WakeWordService.intent(this));
            wake.setChecked(true);
        }, notifications);
    }

    private void render() {
        Radio.State state = radio.state();
        boolean idle = radio.isIdle();
        boolean listening = state == Radio.State.LISTENING;
        boolean telling = radio.isTelling();
        language.setEnabled(idle);
        if (language.getSelectedItemPosition() != radio.language()) {
            language.setSelection(radio.language());
        }
        ask.setEnabled(idle || (listening && !telling));
        tell.setEnabled(idle || (listening && telling));
        showPhoto.setEnabled(idle);
        ask.setText(listening && !telling ? R.string.done : R.string.ask);
        tell.setText(listening && telling ? R.string.done : R.string.tell);
        wake.setChecked(WakeWordService.isRunning());
        status.setText(switch (state) {
            case WAITING -> waiting();
            case LISTENING -> getString(R.string.listening);
            case TUNING -> getString(R.string.tuning);
            case ON_AIR -> getString(R.string.on_air);
            case PAUSED -> getString(R.string.paused);
            case FINISHED -> getString(R.string.finished);
            case PROBLEM -> radio.problem();
        });
        play.setText(switch (state) {
            case WAITING, FINISHED, PROBLEM -> R.string.play;
            case LISTENING, TUNING -> R.string.cancel;
            case ON_AIR -> R.string.pause;
            case PAUSED -> R.string.resume;
        });
        script.removeAllViews();
        for (String line : radio.lines()) {
            TextView view = new TextView(this);
            view.setText(line);
            view.setTextSize(18);
            view.setTextColor(getColor(R.color.ink));
            view.setPadding(0, 16, 0, 16);
            script.addView(view);
        }
    }

    private String waiting() {
        int count = radio.storyCount();
        if (count == 0) return getString(R.string.no_news);
        return getResources().getQuantityString(
                radio.isSample() ? R.plurals.waiting_sample : R.plurals.waiting, count, count);
    }

    @Override
    protected void onResume() {
        super.onResume();
        // The chosen apps, or the permission to read them, may have changed on another screen.
        render();
    }

    @Override
    protected void onStop() {
        super.onStop();
        // A tapped recording ends when Tara leaves the screen. One she was called for goes on.
        if (radio.state() == Radio.State.LISTENING && !radio.isHandsFree()) radio.cancel();
    }

    @Override
    protected void onDestroy() {
        radio.removeListener(onRadioChanged);
        if (isFinishing() && !WakeWordService.isRunning()) radio.cancel();
        super.onDestroy();
    }
}
