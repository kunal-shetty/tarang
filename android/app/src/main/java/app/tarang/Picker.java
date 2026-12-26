package app.tarang;

import android.app.Dialog;
import android.content.Context;
import android.view.LayoutInflater;
import android.view.ViewGroup;
import android.widget.LinearLayout;
import android.widget.TextView;
import com.google.android.material.bottomsheet.BottomSheetBehavior;
import com.google.android.material.bottomsheet.BottomSheetDialog;
import java.util.function.IntConsumer;

/** Choices, printed as boxes: in a drawer that slides up, or straight on a page. */
final class Picker {

    static Dialog open(
            Context context, int title, String[] choices, int columns, int chosen, IntConsumer onChoice) {
        BottomSheetDialog drawer = new BottomSheetDialog(context);
        drawer.setContentView(R.layout.picker);
        drawer.<TextView>findViewById(R.id.picker_title).setText(title);
        fill(drawer.findViewById(R.id.picker_choices), choices, columns, chosen, index -> {
            drawer.dismiss();
            onChoice.accept(index);
        });
        drawer.getBehavior().setState(BottomSheetBehavior.STATE_EXPANDED);
        drawer.show();
        return drawer;
    }

    static void fill(LinearLayout into, String[] choices, int columns, int chosen, IntConsumer onChoice) {
        into.removeAllViews();
        int gap = Math.round(5 * into.getResources().getDisplayMetrics().density);
        LinearLayout row = null;
        for (int i = 0; i < choices.length; i++) {
            if (i % columns == 0) {
                row = new LinearLayout(into.getContext());
                into.addView(row, new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
            }
            TextView choice = (TextView) LayoutInflater.from(into.getContext()).inflate(R.layout.choice, row, false);
            choice.setText(choices[i]);
            choice.setSelected(i == chosen);
            int index = i;
            choice.setOnClickListener(view -> onChoice.accept(index));
            LinearLayout.LayoutParams size =
                    new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1);
            size.setMargins(i % columns == 0 ? 0 : gap, gap, i % columns == columns - 1 ? 0 : gap, gap);
            row.addView(choice, size);
        }
    }

    private Picker() {}
}
