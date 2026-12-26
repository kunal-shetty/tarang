package app.tarang;

import android.content.Context;
import android.content.Intent;
import android.graphics.Paint;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;
import java.util.List;

/** Gives the home screen the rows of the widget's to-do list. */
public final class TaskRows extends RemoteViewsService {

    /** Android asks for rows on its own threads, so the main thread leaves a copy here. */
    private static volatile List<Task> tasks = List.of();

    static void show(List<Task> now) {
        tasks = List.copyOf(now);
    }

    static boolean isShowing(List<Task> now) {
        return tasks.equals(now);
    }

    @Override
    public RemoteViewsFactory onGetViewFactory(Intent intent) {
        // The app may have been closed since the list was last drawn.
        show(Radio.get(this).tasks());
        return new Rows(this);
    }

    private static final class Rows implements RemoteViewsFactory {

        private final Context context;
        private List<Task> shown = List.of();

        Rows(Context context) {
            this.context = context.getApplicationContext();
        }

        @Override
        public void onDataSetChanged() {
            shown = tasks;
        }

        @Override
        public RemoteViews getViewAt(int position) {
            // The list can shrink while Android is still asking.
            if (position >= shown.size()) return null;
            Task task = shown.get(position);
            boolean done = task.isDone();
            RemoteViews row = new RemoteViews(context.getPackageName(), R.layout.widget_task);
            row.setTextViewText(R.id.task_text, task.when().isEmpty()
                    ? task.text()
                    : context.getString(R.string.todo_when, task.text(), task.when()));
            row.setInt(R.id.task_text, "setPaintFlags",
                    Paint.ANTI_ALIAS_FLAG | (done ? Paint.STRIKE_THRU_TEXT_FLAG : 0));
            row.setTextColor(R.id.task_text, context.getColor(done ? R.color.soft : R.color.ink));
            row.setImageViewResource(R.id.task_box, done ? R.drawable.ic_box_done : R.drawable.ic_box);
            row.setContentDescription(R.id.task_box,
                    context.getString(done ? R.string.todo_done : R.string.todo_not_done));
            row.setOnClickFillInIntent(R.id.task, new Intent().putExtra(TaraWidget.TASK, task.id()));
            return row;
        }

        @Override
        public int getCount() {
            return shown.size();
        }

        @Override
        public long getItemId(int position) {
            return position < shown.size() ? shown.get(position).id().hashCode() : 0;
        }

        @Override
        public boolean hasStableIds() {
            return true;
        }

        @Override
        public int getViewTypeCount() {
            return 1;
        }

        @Override
        public RemoteViews getLoadingView() {
            return null;
        }

        @Override
        public void onCreate() {}

        @Override
        public void onDestroy() {}
    }
}
