package app.tarang;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.io.File;
import java.nio.file.Files;
import org.json.JSONObject;
import org.junit.Before;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

public class StoryStoreTest {

    private static final long NOW = 1_800_000_000_000L;

    @Rule public final TemporaryFolder folder = new TemporaryFolder();
    private File file;
    private StoryStore store;

    @Before
    public void open() {
        file = new File(folder.getRoot(), "stories.json");
        store = new StoryStore(file);
    }

    private static Story story(String id, String app, String text, long time) {
        return new Story(id, app, "chat", "Rahul", text, time);
    }

    @Test
    public void tenUpdatesToOneChatStayOneStory() {
        for (int i = 0; i < 10; i++) store.put(story("chat", "app", "message " + i, NOW + i), NOW + i);
        assertEquals(1, store.recent(NOW + 10).size());
        assertEquals("message 9", store.recent(NOW + 10).get(0).text());
    }

    @Test
    public void keepsTheNewestThirtyForOneDay() {
        store.put(story("old", "app", "old", NOW - StoryStore.KEEP_MS), NOW);
        for (int i = 0; i < 40; i++) store.put(story("s" + i, "app", "text", NOW + i), NOW + i);
        assertEquals(StoryStore.MAX_STORIES, store.recent(NOW + 40).size());
        assertEquals("s39", store.recent(NOW + 40).get(0).id());
        assertTrue(store.recent(NOW + 40 + StoryStore.KEEP_MS).isEmpty());
    }

    @Test
    public void survivesARestartAndADamagedFile() throws Exception {
        store.put(story("a", "app", "नमस्ते", NOW), NOW);
        assertEquals("नमस्ते", new StoryStore(file).recent(NOW).get(0).text());
        Files.write(file.toPath(), "[{".getBytes());
        assertTrue(new StoryStore(file).recent(NOW).isEmpty());
    }

    @Test
    public void forgetsAnAppThatIsSwitchedOff() throws Exception {
        store.put(story("a", "one", "secret plan", NOW), NOW);
        store.put(story("b", "two", "text", NOW), NOW);
        store.removeIf(story -> story.app().equals("one"));
        assertEquals(1, store.recent(NOW).size());
        assertFalse(new String(Files.readAllBytes(file.toPath())).contains("secret plan"));
    }

    @Test
    public void deletesDayOldStoriesFromTheFile() throws Exception {
        store.put(story("a", "app", "old plan", NOW), NOW);
        store.recent(NOW + StoryStore.KEEP_MS);
        assertFalse(new String(Files.readAllBytes(file.toPath())).contains("old plan"));
    }

    @Test
    public void sendsNeitherTheAppNorTheExactTime() throws Exception {
        JSONObject sent = story("0|com.example|1", "com.example", "text", NOW - 125_000).toSend("n0", NOW);
        assertFalse(sent.toString().contains("com.example"));
        assertFalse(sent.has("time"));
        assertEquals(2, sent.getInt("minutesAgo"));
    }
}
