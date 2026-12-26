package app.tarang;

import android.content.Context;
import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.function.Predicate;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** The to-do list, in a file only this app can read. Use it only on the main thread. */
final class TaskStore {

    static final long KEEP_MS = 7 * 24 * 60 * 60_000L;
    /** A ticked task stays long enough to undo a slip of the thumb. */
    static final long KEEP_DONE_MS = 60 * 60_000L;

    private static TaskStore instance;

    static TaskStore get(Context context) {
        if (instance == null) {
            instance = new TaskStore(new File(context.getApplicationContext().getFilesDir(), "tasks.json"));
        }
        return instance;
    }

    private final File file;
    private final List<Task> tasks = new ArrayList<>();
    /** Versions of stories that have been turned into tasks, so nobody pays for them twice. */
    private final Set<String> read = new HashSet<>();

    TaskStore(File file) {
        this.file = file;
        if (!file.exists()) return;
        try {
            JSONObject saved = new JSONObject(
                    new String(Files.readAllBytes(file.toPath()), StandardCharsets.UTF_8));
            JSONArray savedTasks = saved.getJSONArray("tasks");
            for (int i = 0; i < savedTasks.length(); i++) tasks.add(Task.fromDisk(savedTasks.getJSONObject(i)));
            JSONArray savedRead = saved.getJSONArray("read");
            for (int i = 0; i < savedRead.length(); i++) read.add(savedRead.getString(i));
        } catch (IOException | JSONException e) {
            // A damaged file holds nothing worth keeping.
            tasks.clear();
            read.clear();
        }
    }

    /** What is left to do comes first, newest first. */
    List<Task> list(long now) {
        if (tasks.removeIf(task -> now - task.time() >= KEEP_MS
                || task.isDone() && now - task.doneAt() >= KEEP_DONE_MS)) {
            save();
        }
        List<Task> list = new ArrayList<>(tasks);
        list.sort(Comparator.comparing(Task::isDone)
                .thenComparing(Comparator.comparingLong(Task::time).reversed()));
        return list;
    }

    void toggle(String id, long now) {
        tasks.replaceAll(task -> task.id().equals(id)
                ? new Task(task.source(), task.app(), task.text(), task.when(), task.time(), task.isDone() ? 0 : now)
                : task);
        save();
    }

    /** A spoken reminder is already a task. */
    void addNote(Story note) {
        tasks.add(new Task(note.id(), note.app(), note.text(), "", note.time(), 0));
        read.add(version(note));
        save();
    }

    /** The stories that have not been turned into tasks, or have changed since. */
    List<Story> unread(List<Story> stories) {
        List<Story> unread = new ArrayList<>(stories);
        unread.removeIf(story -> read.contains(version(story)));
        return unread;
    }

    /** Adds what came of `asked`. `current` is every story there is now. */
    void add(List<Task> found, List<Story> asked, Collection<Story> current) {
        Set<String> sources = new HashSet<>();
        for (Story story : asked) sources.add(story.id());
        // A chat with new messages replaces what it asked for before.
        tasks.removeIf(task -> !task.isDone() && sources.contains(task.source()));
        tasks.addAll(found);
        Set<String> known = new HashSet<>();
        for (Story story : current) known.add(version(story));
        read.retainAll(known);
        for (Story story : asked) read.add(version(story));
        save();
    }

    void removeIf(Predicate<Task> test) {
        if (tasks.removeIf(test)) save();
    }

    private static String version(Story story) {
        return story.id() + "@" + story.text().hashCode();
    }

    private void save() {
        try {
            JSONArray savedTasks = new JSONArray();
            for (Task task : tasks) savedTasks.put(task.toDisk());
            JSONObject saved = new JSONObject().put("tasks", savedTasks).put("read", new JSONArray(read));
            // Written beside the real file first, so a crash cannot leave half a file.
            File next = new File(file.getPath() + ".new");
            Files.write(next.toPath(), saved.toString().getBytes(StandardCharsets.UTF_8));
            Files.move(next.toPath(), file.toPath(), StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException | JSONException e) {
            throw new IllegalStateException("Could not save tasks", e);
        }
    }
}
