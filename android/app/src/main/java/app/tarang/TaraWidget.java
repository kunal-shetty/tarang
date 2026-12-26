package app.tarang;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import java.util.List;

/** Tara on the home screen: one button to hear the news, and a to-do list to tick off. */
public final class TaraWidget extends AppWidgetProvider {

    /** The id of the task that was tapped. */
    static final String TASK = "task";
    private static final String TOGGLE = "app.tarang.TOGGLE";
    private static final String MAKE_LIST = "app.tarang.MAKE_LIST";
    /** Lower than this, in dp, there is room for one row only. */
    private static final int TWO_ROWS = 120;
    /** From here on, there is room for the bar of buttons. */
    private static final int THREE_ROWS = 240;

    @Override
    public void onReceive(Context context, Intent intent) {
        if (MAKE_LIST.equals(intent.getAction())) {
            TodoJob.start(context);
        } else if (TOGGLE.equals(intent.getAction()) && intent.hasExtra(TASK)) {
            TaskStore.get(context).toggle(intent.getStringExtra(TASK), System.currentTimeMillis());
            update(context, Radio.get(context));
        } else {
            super.onReceive(context, intent);
        }
    }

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
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, TaraWidget.class));
        if (ids.length == 0) return;
        List<Task> tasks = radio.tasks();
        boolean changed = !TaskRows.isShowing(tasks);
        TaskRows.show(tasks);
        for (int id : ids) {
            // The height when the phone is upright. Some home screens do not say.
            int height = manager.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT);
            if (height > 0 && height < TWO_ROWS) {
                manager.updateAppWidget(id, small(context, radio));
                continue;
            }
            RemoteViews views = full(context, radio, tasks);
            boolean tall = height == 0 || height >= THREE_ROWS;
            boolean playing = radio.isPlaying();
            views.setViewVisibility(R.id.widget_talk, tall && !playing ? View.VISIBLE : View.GONE);
            views.setViewVisibility(R.id.widget_playing, tall && playing ? View.VISIBLE : View.GONE);
            manager.updateAppWidget(id, views);
        }
        if (changed) manager.notifyAppWidgetViewDataChanged(ids, R.id.widget_tasks);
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

    private static RemoteViews full(Context context, Radio radio, List<Task> tasks) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget);
        views.setOnClickPendingIntent(R.id.widget_open, PendingIntent.getActivity(
                context, 0, new Intent(context, MainActivity.class), PendingIntent.FLAG_IMMUTABLE));
        views.setTextViewText(R.id.widget_status, radio.state() == Radio.State.WAITING
                ? new Listener(context).greeting(context).replace('\n', ' ')
                : radio.status());
        String line = line(context, radio);
        views.setTextViewText(R.id.widget_line, line);
        views.setViewVisibility(R.id.widget_line, line.isEmpty() ? View.GONE : View.VISIBLE);

        int icon = switch (radio.state()) {
            case LISTENING, TUNING -> R.drawable.ic_stop;
            case ON_AIR -> R.drawable.ic_pause;
            default -> R.drawable.ic_play;
        };
        views.setTextViewText(R.id.widget_play, context.getString(radio.button()));
        views.setTextViewCompoundDrawablesRelative(R.id.widget_play, icon, 0, 0, 0);
        views.setOnClickPendingIntent(R.id.widget_play, PlaybackService.press(context));

        views.setOnClickPendingIntent(R.id.widget_previous, PlaybackService.previous(context));
        views.setOnClickPendingIntent(R.id.widget_next, PlaybackService.next(context));
        views.setOnClickPendingIntent(R.id.widget_stop, PlaybackService.stop(context));
        views.setOnClickPendingIntent(R.id.widget_talk, MainActivity.talkFromWidget(context));
        views.setOnClickPendingIntent(R.id.widget_make, PendingIntent.getBroadcast(
                context, 0, intent(context, MAKE_LIST), PendingIntent.FLAG_IMMUTABLE));

        views.setTextViewText(R.id.widget_todo, heading(context, tasks));
        views.setEmptyView(R.id.widget_tasks, R.id.widget_empty);
        views.setRemoteAdapter(R.id.widget_tasks, new Intent(context, TaskRows.class));
        // Each row adds its own task to this, which Android allows only if it is mutable.
        int mutable = Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0;
        views.setPendingIntentTemplate(R.id.widget_tasks, PendingIntent.getBroadcast(
                context, 0, intent(context, TOGGLE), PendingIntent.FLAG_UPDATE_CURRENT | mutable));
        return views;
    }

    /** The line she is reading, or what Play is for. */
    private static String line(Context context, Radio radio) {
        if (radio.state() == Radio.State.WAITING) {
            return context.getString(radio.stories().isEmpty() ? R.string.no_news : R.string.widget_ready);
        }
        int line = radio.currentLine();
        return line >= 0 && line < radio.lines().size() ? radio.lines().get(line) : "";
    }

    private static Intent intent(Context context, String action) {
        return new Intent(context, TaraWidget.class).setAction(action);
    }

    private static String heading(Context context, List<Task> tasks) {
        if (TodoJob.isMaking()) return context.getString(R.string.todo_making);
        if (!TodoJob.problem().isEmpty()) return TodoJob.problem();
        int left = 0;
        for (Task task : tasks) if (!task.isDone()) left++;
        if (left > 0) return context.getString(R.string.todo_left, left);
        return context.getString(tasks.isEmpty() ? R.string.todo : R.string.todo_all_done);
    }
}
