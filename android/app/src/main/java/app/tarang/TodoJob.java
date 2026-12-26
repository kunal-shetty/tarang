package app.tarang;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Has the backend turn new messages into tasks, which can take most of a minute, with the app closed. */
public final class TodoJob extends JobService {

    private static final int ID = 1;

    private static boolean making;
    private static String problem = "";
    /** Goes up when Android stops a job, so its late answer is ignored. */
    private static int run;

    static boolean isMaking() {
        return making;
    }

    /** Why the last try failed, or empty. */
    static String problem() {
        return problem;
    }

    static void start(Context context) {
        if (making) return;
        Radio radio = Radio.get(context);
        problem = "";
        if (TaskStore.get(context).unread(radio.stories()).isEmpty()) {
            problem = context.getString(R.string.todo_nothing_new);
            radio.refresh();
            return;
        }
        // No network condition: without a connection, it is better to say so than to wait.
        JobInfo.Builder job = new JobInfo.Builder(ID, new ComponentName(context, TodoJob.class));
        if (Build.VERSION.SDK_INT >= 31) job.setExpedited(true);
        else job.setOverrideDeadline(0);
        JobScheduler scheduler = context.getSystemService(JobScheduler.class);
        making = scheduler.schedule(job.build()) == JobScheduler.RESULT_SUCCESS;
        if (!making && Build.VERSION.SDK_INT >= 31) {
            // Android allows only so much urgent work a day.
            making = scheduler.schedule(job.setExpedited(false).setOverrideDeadline(0).build())
                    == JobScheduler.RESULT_SUCCESS;
        }
        if (!making) problem = context.getString(R.string.lost);
        radio.refresh();
    }

    @Override
    public boolean onStartJob(JobParameters job) {
        making = true;
        int current = run;
        Radio radio = Radio.get(this);
        TaskStore store = TaskStore.get(this);
        List<Story> asked = store.unread(radio.stories());
        String language = Radio.LANGUAGES[radio.language()];
        Handler main = new Handler(Looper.getMainLooper());
        new Thread(() -> {
            List<Task> found = new ArrayList<>();
            String failure = "";
            try {
                if (!asked.isEmpty()) found = ask(language, asked);
            } catch (BulletinClient.ServerException e) {
                failure = e.getMessage();
            } catch (IOException e) {
                Log.w("Tarang", "no to-do list", e);
                failure = getString(R.string.offline);
            } catch (JSONException e) {
                failure = getString(R.string.lost);
            }
            List<Task> tasks = found;
            String message = failure;
            main.post(() -> {
                if (current != run) return;
                if (message.isEmpty()) store.add(tasks, asked, radio.stories());
                finish(message);
                jobFinished(job, false);
            });
        }).start();
        return true;
    }

    private static List<Task> ask(String language, List<Story> asked) throws IOException, JSONException {
        long now = System.currentTimeMillis();
        JSONArray news = new JSONArray();
        // Real ids hold app names, so the backend gets plain numbers instead.
        for (Story story : asked) news.put(story.toSend("n" + news.length(), now));
        JSONArray answer = new BulletinClient().todo(language, news);
        List<Task> found = new ArrayList<>();
        for (int i = 0; i < answer.length(); i++) {
            JSONObject task = answer.getJSONObject(i);
            for (int n = 0; n < asked.size(); n++) {
                if (!task.getString("storyId").equals("n" + n)) continue;
                Story story = asked.get(n);
                // optString would turn a JSON null into the word "null".
                String when = task.isNull("when") ? "" : task.getString("when");
                found.add(new Task(story.id(), story.app(), task.getString("text"), when, now, 0));
            }
        }
        return found;
    }

    private void finish(String message) {
        making = false;
        problem = message;
        Radio.get(this).refresh();
    }

    @Override
    public boolean onStopJob(JobParameters job) {
        run++;
        finish(getString(R.string.lost));
        return false;
    }
}
