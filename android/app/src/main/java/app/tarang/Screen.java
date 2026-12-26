package app.tarang;

import android.os.Bundle;
import android.view.View;
import android.widget.ImageView;
import android.widget.TextView;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.fragment.app.Fragment;
import com.google.android.material.materialswitch.MaterialSwitch;

/** One tab. It draws again whenever Tara does something new. */
public abstract class Screen extends Fragment {

    private final Runnable onRadioChanged = this::draw;
    protected Radio radio;

    Screen(int layout) {
        super(layout);
    }

    /** Sets up the page once. draw() follows. */
    abstract void ready();

    abstract void draw();

    MainActivity host() {
        return (MainActivity) requireActivity();
    }

    <T extends View> T find(int id) {
        return requireView().findViewById(id);
    }

    void onTap(int id, Runnable action) {
        find(id).setOnClickListener(view -> action.run());
    }

    /** Fills in one of the rows made from row.xml. */
    void row(int id, int icon, CharSequence title, CharSequence text) {
        View row = find(id);
        row.<ImageView>findViewById(R.id.row_icon).setImageResource(icon);
        row.<TextView>findViewById(R.id.row_title).setText(title);
        row.<TextView>findViewById(R.id.row_text).setText(text);
    }

    MaterialSwitch rowSwitch(int id) {
        return find(id).findViewById(R.id.row_switch);
    }

    void enable(int id, boolean on) {
        View view = find(id);
        view.setEnabled(on);
        view.setAlpha(on ? 1 : 0.5f);
    }

    /** Asking and telling share the microphone, so only the one in use can be tapped again. */
    boolean isBusyWith(boolean telling) {
        return radio.state() == Radio.State.LISTENING && radio.isTelling() == telling;
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle saved) {
        radio = Radio.get(requireContext());
        ready();
    }

    @Override
    public void onStart() {
        super.onStart();
        radio.addListener(onRadioChanged);
        draw();
    }

    @Override
    public void onStop() {
        radio.removeListener(onRadioChanged);
        super.onStop();
    }
}
