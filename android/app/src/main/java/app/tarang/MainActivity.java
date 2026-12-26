package app.tarang;

import android.Manifest;
import android.app.Dialog;
import android.app.PendingIntent;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.widget.Button;
import android.widget.TextView;
import android.widget.Toast;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.PickVisualMediaRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import androidx.core.content.IntentCompat;
import androidx.core.view.ViewCompat;
import com.google.android.material.bottomnavigation.BottomNavigationView;

/** Holds the tabs, and is where things shared from other apps arrive. */
public final class MainActivity extends AppCompatActivity {

    // The widget's buttons that need the screen.
    static final String ASK = "app.tarang.ASK";
    static final String TELL = "app.tarang.TELL";
    static final String PHOTO = "app.tarang.PHOTO";
    static final String NEWS = "app.tarang.NEWS";
    static final String LANGUAGE = "app.tarang.LANGUAGE";
    private static final String FROM_WIDGET = "app.tarang.FromWidget";

    private Radio radio;
    private final Runnable onRadioChanged = this::drawStrip;
    private final ActivityResultLauncher<String[]> askPermission = registerForActivityResult(
            new ActivityResultContracts.RequestMultiplePermissions(), granted -> onPermissionAnswered());
    private final ActivityResultLauncher<PickVisualMediaRequest> pickPhoto = registerForActivityResult(
            new ActivityResultContracts.PickVisualMedia(), photo -> {
                if (photo != null) radio.sharePhoto(photo);
            });
    private final OnBackPressedCallback toRadio = new OnBackPressedCallback(false) {
        @Override
        public void handleOnBackPressed() {
            tabs.setSelectedItemId(R.id.tab_radio);
        }
    };

    /** What to do once Android's question has been answered. */
    private Runnable afterPermission;
    private BottomNavigationView tabs;
    private Dialog languages;

    @Override
    protected void onCreate(Bundle saved) {
        Edges.enable(this);
        super.onCreate(saved);
        radio = Radio.get(this);
        boolean sharing = Intent.ACTION_SEND.equals(getIntent().getAction());
        // Someone who shares a message wants to hear it now. The welcome can wait.
        if (saved == null && !sharing && !new Listener(this).isWelcomed()) {
            startActivity(new Intent(this, WelcomeActivity.class));
            finish();
            return;
        }
        setContentView(R.layout.activity_main);
        Edges.pad(findViewById(R.id.root));
        tabs = findViewById(R.id.tabs);
        // The root has already made room for the system's own bar.
        ViewCompat.setOnApplyWindowInsetsListener(tabs, (view, insets) -> insets);
        tabs.setOnItemSelectedListener(item -> {
            open(item.getItemId());
            return true;
        });
        tabs.setOnItemReselectedListener(item -> {});
        findViewById(R.id.strip_button).setOnClickListener(view -> play());
        getOnBackPressedDispatcher().addCallback(this, toRadio);
        if (saved == null) {
            open(R.id.tab_radio);
            receive(getIntent());
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        receive(intent);
    }

    private void open(int tab) {
        Screen screen = tab == R.id.tab_news ? new NewsScreen()
                : tab == R.id.tab_studio ? new StudioScreen()
                : tab == R.id.tab_you ? new YouScreen()
                : new RadioScreen();
        getSupportFragmentManager().beginTransaction()
                .setCustomAnimations(android.R.anim.fade_in, android.R.anim.fade_out)
                .replace(R.id.stage, screen)
                .commit();
        drawStrip(tab);
    }

    private void drawStrip() {
        drawStrip(tabs.getSelectedItemId());
    }

    /** The front page shows what she is doing. On the other tabs, a strip above the bar does. */
    private void drawStrip(int tab) {
        toRadio.setEnabled(tab != R.id.tab_radio);
        boolean quiet = radio.state() == Radio.State.WAITING || radio.state() == Radio.State.FINISHED;
        findViewById(R.id.strip).setVisibility(quiet || tab == R.id.tab_radio ? View.GONE : View.VISIBLE);
        this.<TextView>findViewById(R.id.strip_status).setText(radio.status());
        this.<Button>findViewById(R.id.strip_button).setText(radio.button());
    }

    static PendingIntent fromWidget(Context context, String action) {
        Intent intent = new Intent(action).setClassName(context, FROM_WIDGET);
        return PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_IMMUTABLE);
    }

    private void onWidget(String action) {
        // Left open from last time, it would hide her.
        if (languages != null) languages.dismiss();
        tabs.setSelectedItemId(NEWS.equals(action) ? R.id.tab_news : R.id.tab_radio);
        switch (action) {
            case ASK -> talk(false);
            case TELL -> talk(true);
            case PHOTO -> showPhoto();
            case LANGUAGE -> pickLanguage();
            default -> {}
        }
    }

    /** What the widget asked for, or "Share to Tara": text or a photo from any app. */
    private void receive(Intent intent) {
        // Reopening from the recent apps list delivers the old share again.
        boolean old = (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0;
        if (old) return;
        ComponentName door = intent.getComponent();
        if (door != null && FROM_WIDGET.equals(door.getClassName()) && intent.getAction() != null) {
            // Android gives the microphone only to a screen that is already open.
            tabs.post(() -> onWidget(intent.getAction()));
            return;
        }
        if (!Intent.ACTION_SEND.equals(intent.getAction())) return;
        tabs.setSelectedItemId(R.id.tab_radio);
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

    // What the tabs ask for

    void play() {
        // The service keeps a bulletin going after the screen is off.
        if (radio.isIdle()) PlaybackService.play(this);
        else radio.press();
    }

    void talk(boolean telling) {
        withMicrophone(() -> radio.listen(telling));
    }

    void showPhoto() {
        pickPhoto.launch(new PickVisualMediaRequest.Builder()
                .setMediaType(ActivityResultContracts.PickVisualMedia.ImageOnly.INSTANCE)
                .build());
    }

    void pickLanguage() {
        languages = Picker.open(this, R.string.language_ask, Radio.LANGUAGE_NAMES, 3, radio.language(), index -> {
            radio.setLanguage(index);
            radio.refresh();
        });
    }

    void setReminder(int index) {
        new Listener(this).setReminder(index);
        Reminder.schedule(this);
        radio.refresh();
        if (index == 0 || mayNotify(this)) return;
        ask(() -> {
            if (!mayNotify(this)) Toast.makeText(this, R.string.needs_notifications, Toast.LENGTH_LONG).show();
        }, Manifest.permission.POST_NOTIFICATIONS);
    }

    void toggleWakeWord() {
        if (WakeWordService.isRunning()) {
            stopService(WakeWordService.intent(this));
            return;
        }
        String[] notifications = Build.VERSION.SDK_INT >= 33
                ? new String[] {Manifest.permission.POST_NOTIFICATIONS}
                : new String[0];
        withMicrophone(
                () -> ContextCompat.startForegroundService(this, WakeWordService.intent(this)), notifications);
    }

    static boolean mayNotify(Context context) {
        // Before Android 13 nobody asks, so a refusal can only be undone in the settings.
        return Build.VERSION.SDK_INT < 33 || NotificationManagerCompat.from(context).areNotificationsEnabled();
    }

    private void withMicrophone(Runnable action, String... alsoAsk) {
        if (hasMicrophone()) {
            action.run();
            return;
        }
        String[] permissions = new String[alsoAsk.length + 1];
        permissions[0] = Manifest.permission.RECORD_AUDIO;
        System.arraycopy(alsoAsk, 0, permissions, 1, alsoAsk.length);
        ask(() -> {
            if (hasMicrophone()) action.run();
            else Toast.makeText(this, R.string.needs_mic, Toast.LENGTH_LONG).show();
        }, permissions);
    }

    private void ask(Runnable then, String... permissions) {
        afterPermission = then;
        askPermission.launch(permissions);
    }

    private boolean hasMicrophone() {
        return checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
    }

    private void onPermissionAnswered() {
        Runnable then = afterPermission;
        afterPermission = null;
        if (then != null) then.run();
    }

    @Override
    protected void onStart() {
        super.onStart();
        if (tabs == null) return; // On the way to the welcome.
        radio.addListener(onRadioChanged);
        drawStrip();
    }

    @Override
    protected void onResume() {
        super.onResume();
        // The chosen apps, or the permission to read them, may have changed on another screen.
        radio.refresh();
    }

    @Override
    protected void onStop() {
        super.onStop();
        radio.removeListener(onRadioChanged);
        // A tapped recording ends when Tara leaves the screen. One she was called for goes on.
        if (radio.state() == Radio.State.LISTENING && !radio.isHandsFree()) radio.cancel();
    }

    @Override
    protected void onDestroy() {
        // A bulletin goes on without the screen, like any radio. Its notification can stop it.
        if (tabs != null && isFinishing() && !WakeWordService.isRunning() && !PlaybackService.isRunning()) {
            radio.cancel();
        }
        super.onDestroy();
    }
}
