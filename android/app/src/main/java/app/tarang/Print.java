package app.tarang;

import android.content.Context;
import android.graphics.Typeface;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.text.style.StyleSpan;

/** Small pieces of print that need more than a style. */
final class Print {

    /** A message with its sender above it, in red. */
    static CharSequence slip(Context context, String sender, String text) {
        SpannableStringBuilder slip = new SpannableStringBuilder(sender);
        slip.setSpan(new ForegroundColorSpan(context.getColor(R.color.red_ink)), 0, sender.length(),
                Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        slip.setSpan(new StyleSpan(Typeface.BOLD), 0, sender.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        return slip.append("\n").append(text);
    }

    static String ago(Context context, long time) {
        long minutes = Math.max(0, (System.currentTimeMillis() - time) / 60_000);
        if (minutes == 0) return context.getString(R.string.now);
        return minutes < 60
                ? context.getString(R.string.minutes_ago, minutes)
                : context.getString(R.string.hours_ago, minutes / 60);
    }

    private Print() {}
}
