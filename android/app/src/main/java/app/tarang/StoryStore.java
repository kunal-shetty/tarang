package app.tarang;

import android.content.Context;
import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Predicate;
import org.json.JSONArray;
import org.json.JSONException;

/** The last day's stories, in a file only this app can read. Use it only on the main thread. */
final class StoryStore {

    /** The backend accepts this many at once. */
    static final int MAX_STORIES = 30;
    static final long KEEP_MS = 24 * 60 * 60_000L;
    private static final int MAX_TEXT = 2000;
    private static final int MAX_SENDER = 80;

    private static StoryStore instance;

    static StoryStore get(Context context) {
        if (instance == null) {
            instance = new StoryStore(new File(context.getApplicationContext().getFilesDir(), "stories.json"));
        }
        return instance;
    }

    private final File file;
    private final Map<String, Story> stories = new LinkedHashMap<>();
    private Runnable listener = () -> {};

    StoryStore(File file) {
        this.file = file;
        if (!file.exists()) return;
        try {
            JSONArray saved = new JSONArray(new String(Files.readAllBytes(file.toPath()), StandardCharsets.UTF_8));
            for (int i = 0; i < saved.length(); i++) {
                Story story = Story.fromDisk(saved.getJSONObject(i));
                stories.put(story.id(), story);
            }
        } catch (IOException | JSONException e) {
            // A damaged file holds nothing worth keeping.
            stories.clear();
        }
    }

    void setListener(Runnable listener) {
        this.listener = listener;
    }

    /** Adds a story, or replaces the one with the same id, so ten updates to a chat stay one story. */
    void put(Story story, long now) {
        Story trimmed = new Story(
                story.id(), story.app(), story.category(),
                cut(story.sender(), MAX_SENDER), cut(story.text(), MAX_TEXT), story.time());
        if (trimmed.equals(stories.get(story.id()))) return;
        stories.put(story.id(), trimmed);
        List<Story> kept = recent(now);
        stories.clear();
        for (Story recent : kept) stories.put(recent.id(), recent);
        changed();
    }

    void removeIf(Predicate<Story> test) {
        if (stories.values().removeIf(test)) changed();
    }

    /** Newest first. Anything older than a day is deleted, from the file as well. */
    List<Story> recent(long now) {
        if (stories.values().removeIf(story -> now - story.time() >= KEEP_MS)) save();
        List<Story> recent = new ArrayList<>(stories.values());
        recent.sort(Comparator.comparingLong(Story::time).reversed());
        return recent.size() > MAX_STORIES ? new ArrayList<>(recent.subList(0, MAX_STORIES)) : recent;
    }

    private void changed() {
        save();
        listener.run();
    }

    private void save() {
        try {
            JSONArray saved = new JSONArray();
            for (Story story : stories.values()) saved.put(story.toDisk());
            // Written beside the real file first, so a crash cannot leave half a file.
            File next = new File(file.getPath() + ".new");
            Files.write(next.toPath(), saved.toString().getBytes(StandardCharsets.UTF_8));
            Files.move(next.toPath(), file.toPath(), StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException | JSONException e) {
            throw new IllegalStateException("Could not save stories", e);
        }
    }

    private static String cut(String text, int max) {
        if (text.length() <= max) return text;
        // Never cut an emoji in half.
        return text.substring(0, Character.isHighSurrogate(text.charAt(max - 1)) ? max - 1 : max);
    }
}
