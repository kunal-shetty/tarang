package app.tarang;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.io.File;
import java.nio.file.Files;
import java.util.List;
import org.junit.Before;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

public class TaskStoreTest {

    private static final long NOW = 1_800_000_000_000L;

    @Rule public final TemporaryFolder folder = new TemporaryFolder();
    private File file;
    private TaskStore store;

    @Before
    public void open() {
        file = new File(folder.getRoot(), "tasks.json");
        store = new TaskStore(file);
    }

    private static Story story(String id, String text) {
        return new Story(id, "app", "chat", "Rahul", text, NOW);
    }

    private static Task task(String source, String text) {
        return new Task(source, "app", text, "", NOW, 0);
    }

    private void add(Story story, Task... tasks) {
        store.add(List.of(tasks), List.of(story), List.of(story));
    }

    @Test
    public void readsEachMessageOnlyOnceUntilItChanges() {
        Story milk = story("chat", "Bring milk");
        add(milk, task("chat", "Bring milk"));
        assertTrue(store.unread(List.of(milk)).isEmpty());
        assertTrue(new TaskStore(file).unread(List.of(milk)).isEmpty());
        assertEquals(1, store.unread(List.of(story("chat", "Bring milk and eggs"))).size());
    }

    @Test
    public void aChangedChatReplacesItsOldTasksButNotTheTickedOnes() {
        add(story("chat", "1"), task("chat", "Bring milk"), task("chat", "Call Aai"));
        store.toggle(task("chat", "Call Aai").id(), NOW);
        add(story("chat", "2"), task("chat", "Bring eggs"));
        List<Task> list = store.list(NOW);
        assertEquals(List.of("Call Aai", "Bring eggs"), list.stream().map(Task::text).toList());
    }

    @Test
    public void aTickedTaskKeepsItsPlace() {
        add(story("chat", "1"), task("chat", "Bring milk"), task("chat", "Call Aai"));
        store.toggle(task("chat", "Bring milk").id(), NOW);
        assertEquals("Bring milk", store.list(NOW).get(0).text());
    }

    @Test
    public void ticksOffAndUndoesAcrossARestart() {
        Task milk = task("chat", "Bring milk");
        add(story("chat", "1"), milk);
        store.toggle(milk.id(), NOW);
        assertTrue(new TaskStore(file).list(NOW).get(0).isDone());
        store.toggle(milk.id(), NOW);
        assertFalse(new TaskStore(file).list(NOW).get(0).isDone());
    }

    @Test
    public void forgetsDoneTasksAfterAnHourAndTheRestAfterAWeek() throws Exception {
        add(story("chat", "1"), task("chat", "Bring milk"), task("chat", "Call Aai"));
        store.toggle(task("chat", "Bring milk").id(), NOW);
        assertEquals(1, store.list(NOW + TaskStore.KEEP_DONE_MS).size());
        assertTrue(store.list(NOW + TaskStore.KEEP_MS).isEmpty());
        assertFalse(new String(Files.readAllBytes(file.toPath())).contains("Call Aai"));
    }

    @Test
    public void aSpokenReminderIsATaskWithoutAskingTheBackend() {
        Story note = story("note-1", "Pay the bill");
        store.addNote(note);
        assertEquals("Pay the bill", store.list(NOW).get(0).text());
        assertTrue(store.unread(List.of(note)).isEmpty());
    }

    @Test
    public void survivesADamagedFile() throws Exception {
        Files.write(file.toPath(), "{[".getBytes());
        assertTrue(new TaskStore(file).list(NOW).isEmpty());
    }
}
