package app.tarang;

import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.TextView;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;

/** The front page: Tara, the big button and what she said. */
public final class RadioScreen extends Screen {

    private static final int[] SLIPS = {R.id.slip1, R.id.slip2, R.id.slip3};

    public RadioScreen() {
        super(R.layout.screen_radio);
    }

    @Override
    void ready() {
        this.<TextView>find(R.id.date).setText(
                DateTimeFormatter.ofPattern("EEE, d MMM", Locale.ENGLISH).format(LocalDate.now()));
        TaraView tara = find(R.id.tara);
        tara.setOnClickListener(view -> tara.hop());
        onTap(R.id.language, host()::pickLanguage);
        onTap(R.id.play, host()::play);
        onTap(R.id.ask, () -> host().talk(false));
        onTap(R.id.tell, () -> host().talk(true));
    }

    @Override
    void draw() {
        boolean idle = radio.isIdle();
        this.<TextView>find(R.id.greeting).setText(new Listener(requireContext()).greeting(requireContext()));
        this.<TaraView>find(R.id.tara).setState(radio.state());
        this.<TextView>find(R.id.status).setText(radio.status());
        this.<Button>find(R.id.play).setText(radio.button());
        this.<Button>find(R.id.language).setText(Radio.LANGUAGE_NAMES[radio.language()]);
        this.<Button>find(R.id.ask).setText(isBusyWith(false) ? R.string.done : R.string.ask);
        this.<Button>find(R.id.tell).setText(isBusyWith(true) ? R.string.done : R.string.tell);
        enable(R.id.language, idle);
        enable(R.id.ask, idle || isBusyWith(false));
        enable(R.id.tell, idle || isBusyWith(true));
        find(R.id.sample_note).setVisibility(radio.isSample() ? View.VISIBLE : View.GONE);
        drawSlips(idle);
        drawScript();
    }

    /** The latest messages float around Tara. She gathers them when a bulletin starts. */
    private void drawSlips(boolean idle) {
        List<Story> stories = radio.stories();
        for (int i = 0; i < SLIPS.length; i++) {
            TextView slip = find(SLIPS[i]);
            slip.setVisibility(i < stories.size() ? View.VISIBLE : View.GONE);
            if (i >= stories.size()) continue;
            Story story = stories.get(i);
            slip.setText(Print.slip(requireContext(), story.sender(), story.text()));
            slip.animate()
                    .alpha(idle ? 1 : 0)
                    .scaleX(idle ? 1 : 0.2f)
                    .scaleY(idle ? 1 : 0.2f)
                    .translationX(idle ? 0 : (i == 0 ? 1 : -1) * slip.getWidth())
                    .setDuration(450);
        }
    }

    private void drawScript() {
        ViewGroup script = find(R.id.script);
        List<String> lines = radio.lines();
        find(R.id.script_empty).setVisibility(lines.isEmpty() ? View.VISIBLE : View.GONE);
        // Only new lines are added, so a screen reader does not lose its place.
        if (script.getChildCount() > lines.size()) script.removeAllViews();
        for (int i = 0; i < lines.size(); i++) {
            if (i == script.getChildCount()) {
                script.addView(LayoutInflater.from(getContext()).inflate(R.layout.script_line, script, false));
            }
            TextView line = (TextView) script.getChildAt(i);
            line.setText(lines.get(i));
            line.setBackgroundResource(i == radio.currentLine() ? R.color.dial : R.drawable.script_line);
        }
    }
}
