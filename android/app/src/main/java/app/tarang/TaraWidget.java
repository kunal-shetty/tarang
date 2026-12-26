package app.tarang;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.text.format.DateFormat;
import android.view.View;
import android.widget.RemoteViews;
import java.util.Date;
import java.util.List;

/** Tara on the home screen: the latest news, what she is reading, and buttons for what she can do. */
public final class TaraWidget extends AppWidgetProvider {

    /** Lower than this, in dp, there is room for one row only. */
    private static final int TWO_ROWS = 120;

    /** Also runs every half hour, because old stories expire without anything else happening. */
    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        update(context, Radio.get(context));
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        update(context, Radio.get(context));
    }

    static void update(Context context, Radio radio) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        // Null on the few devices that have no home screen widgets.
        if (manager == null) return;
        for (int id : manager.getAppWidgetIds(new ComponentName(context, TaraWidget.class))) {
            // The height when the phone is upright. Some home screens do not say.
            int height = manager.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT);
            boolean small = height > 0 && height < TWO_ROWS;
            manager.updateAppWidget(id, small ? small(context, radio) : full(context, radio));
        }
    }

    private static RemoteViews small(Context context, Radio radio) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_small);
        views.setTextViewText(R.id.widget_status, radio.status());
        views.setTextViewText(R.id.widget_play, context.getString(radio.button()));
        views.setOnClickPendingIntent(R.id.widget_play, PlaybackService.press(context));
        views.setOnClickPendingIntent(R.id.widget_open, PendingIntent.getActivity(
                context, 0, new Intent(context, MainActivity.class), PendingIntent.FLAG_IMMUTABLE));
        return views;
    }

    private static RemoteViews full(Context context, Radio radio) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget);
        String detail = detail(context, radio);
        views.setTextViewText(R.id.widget_status, radio.status());
        views.setTextViewText(R.id.widget_detail, detail);
        views.setViewVisibility(R.id.widget_detail, detail.isEmpty() ? View.GONE : View.VISIBLE);
        views.setOnClickPendingIntent(R.id.widget_open, PendingIntent.getActivity(
                context, 0, new Intent(context, MainActivity.class), PendingIntent.FLAG_IMMUTABLE));

        String language = Radio.LANGUAGE_NAMES[radio.language()];
        views.setTextViewText(R.id.widget_language, language);
        views.setContentDescription(R.id.widget_language, context.getString(R.string.widget_language, language));

        int icon = switch (radio.state()) {
            case LISTENING, TUNING -> R.drawable.ic_stop;
            case ON_AIR -> R.drawable.ic_pause;
            default -> R.drawable.ic_play;
        };
        views.setTextViewText(R.id.widget_play, context.getString(radio.button()));
        views.setTextViewCompoundDrawables(R.id.widget_play, 0, icon, 0, 0);

        views.setViewVisibility(R.id.widget_idle, radio.isPlaying() ? View.GONE : View.VISIBLE);
        views.setViewVisibility(R.id.widget_playing, radio.isPlaying() ? View.VISIBLE : View.GONE);

        views.setOnClickPendingIntent(R.id.widget_play, PlaybackService.press(context));
        views.setOnClickPendingIntent(R.id.widget_previous, PlaybackService.previous(context));
        views.setOnClickPendingIntent(R.id.widget_next, PlaybackService.next(context));
        views.setOnClickPendingIntent(R.id.widget_stop, PlaybackService.stop(context));
        views.setOnClickPendingIntent(R.id.widget_ask, MainActivity.fromWidget(context, MainActivity.ASK));
        views.setOnClickPendingIntent(R.id.widget_tell, MainActivity.fromWidget(context, MainActivity.TELL));
        views.setOnClickPendingIntent(R.id.widget_photo, MainActivity.fromWidget(context, MainActivity.PHOTO));
        views.setOnClickPendingIntent(R.id.widget_news, MainActivity.fromWidget(context, MainActivity.NEWS));
        views.setOnClickPendingIntent(
                R.id.widget_language, MainActivity.fromWidget(context, MainActivity.LANGUAGE));
        return views;
    }

    /** The line she is reading, or the newest message while she waits. */
    private static String detail(Context context, Radio radio) {
        switch (radio.state()) {
            case TUNING:
                return context.getString(R.string.widget_tuning);
            case LISTENING:
            case PROBLEM:
                return "";
            case ON_AIR:
            case PAUSED:
                int line = radio.currentLine();
                return line >= 0 && line < radio.lines().size() ? radio.lines().get(line) : "";
            default:
                List<Story> stories = radio.stories();
                if (stories.isEmpty()) return "";
                Story newest = stories.get(0);
                String time = DateFormat.getTimeFormat(context).format(new Date(newest.time()));
                String text = newest.text().replaceAll("\\s+", " ");
                return context.getString(R.string.widget_story, newest.sender(), time, text);
        }
    }
}
