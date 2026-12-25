package app.tarang;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

/** Tara on the home screen: how much news is waiting, and one button to hear it. */
public final class TaraWidget extends AppWidgetProvider {

    /** Also runs every half hour, because old stories expire without anything else happening. */
    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        update(context, Radio.get(context));
    }

    static void update(Context context, Radio radio) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        ComponentName widget = new ComponentName(context, TaraWidget.class);
        // Null on the few devices that have no home screen widgets.
        if (manager == null || manager.getAppWidgetIds(widget).length == 0) return;
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget);
        views.setTextViewText(R.id.widget_status, radio.status());
        views.setTextViewText(R.id.widget_play, context.getString(radio.button()));
        views.setOnClickPendingIntent(R.id.widget_play, PlaybackService.press(context));
        views.setOnClickPendingIntent(R.id.widget_open, PendingIntent.getActivity(
                context, 0, new Intent(context, MainActivity.class), PendingIntent.FLAG_IMMUTABLE));
        manager.updateAppWidget(widget, views);
    }
}
