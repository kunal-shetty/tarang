package app.tarang;

import android.view.View;

/** Everything she can do besides the daily news. */
public final class StudioScreen extends Screen {

    public StudioScreen() {
        super(R.layout.screen_studio);
    }

    @Override
    void ready() {
        onTap(R.id.ask, () -> host().talk(false));
        onTap(R.id.tell, () -> host().talk(true));
        onTap(R.id.wake, host()::toggleWakeWord);
        onTap(R.id.photo, host()::showPhoto);
        row(R.id.wake, R.drawable.ic_radio, getString(R.string.wake), getString(R.string.wake_row_text));
        row(R.id.photo, R.drawable.ic_photo, getString(R.string.show_photo), getString(R.string.photo_text));
        row(R.id.share, R.drawable.ic_share, getString(R.string.share_to_tara), getString(R.string.share_text));
        rowSwitch(R.id.wake).setVisibility(View.VISIBLE);
        // This row only explains something, so it should not look like a button.
        find(R.id.share).setClickable(false);
        find(R.id.share).setFocusable(false);
        find(R.id.share).setBackgroundResource(R.drawable.slip);
    }

    @Override
    void draw() {
        boolean idle = radio.isIdle();
        boolean asking = isBusyWith(false);
        boolean telling = isBusyWith(true);
        row(R.id.ask, R.drawable.ic_mic,
                getString(asking ? R.string.done : R.string.ask),
                getString(asking ? R.string.listening : R.string.ask_text));
        row(R.id.tell, R.drawable.ic_note,
                getString(telling ? R.string.done : R.string.tell),
                getString(telling ? R.string.listening : R.string.tell_text));
        enable(R.id.ask, idle || asking);
        enable(R.id.tell, idle || telling);
        enable(R.id.photo, idle);
        rowSwitch(R.id.wake).setChecked(WakeWordService.isRunning());
    }
}
