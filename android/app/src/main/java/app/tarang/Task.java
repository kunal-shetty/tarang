package app.tarang;

import org.json.JSONException;
import org.json.JSONObject;

/**
 * One thing to do. `source` is the story it came from, and `app` that story's app, or empty.
 * `doneAt` is 0 until it is ticked off.
 */
record Task(String source, String app, String text, String when, long time, long doneAt) {

    boolean isDone() {
        return doneAt > 0;
    }

    /** Tells two tasks apart, even from one story. */
    String id() {
        return source + "\n" + text;
    }

    JSONObject toDisk() throws JSONException {
        return new JSONObject()
                .put("source", source)
                .put("app", app)
                .put("text", text)
                .put("when", when)
                .put("time", time)
                .put("doneAt", doneAt);
    }

    static Task fromDisk(JSONObject saved) throws JSONException {
        return new Task(
                saved.getString("source"),
                saved.getString("app"),
                saved.getString("text"),
                saved.getString("when"),
                saved.getLong("time"),
                saved.getLong("doneAt"));
    }
}
