package app.tarang;

import android.graphics.Color;
import android.view.View;
import androidx.activity.ComponentActivity;
import androidx.activity.EdgeToEdge;
import androidx.activity.SystemBarStyle;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

/** Lets the paper run under the status bar, while everything on it stays clear of the edges. */
final class Edges {

    /** The paper is always light, so the system's own icons are dark. */
    private static final SystemBarStyle BARS = SystemBarStyle.light(Color.TRANSPARENT, 0x40000000);

    static void enable(ComponentActivity activity) {
        EdgeToEdge.enable(activity, BARS, BARS);
    }

    static void pad(View root) {
        ViewCompat.setOnApplyWindowInsetsListener(root, (view, insets) -> {
            Insets edges = insets.getInsets(WindowInsetsCompat.Type.systemBars()
                    | WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.ime());
            view.setPadding(edges.left, edges.top, edges.right, edges.bottom);
            return WindowInsetsCompat.CONSUMED;
        });
    }

    private Edges() {}
}
