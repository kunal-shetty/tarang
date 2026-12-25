package app.tarang;

import org.json.JSONException;
import org.json.JSONObject;

/** One piece of news. `app` is the package it came from, or empty if the listener gave it to Tara. */
record Story(String id, String app, String category, String sender, String text, long time) {

    JSONObject toDisk() throws JSONException {
        return new JSONObject()
                .put("id", id)
                .put("app", app)
                .put("category", category)
                .put("sender", sender)
                .put("text", text)
                .put("time", time);
    }

    static Story fromDisk(JSONObject saved) throws JSONException {
        return new Story(
                saved.getString("id"),
                saved.getString("app"),
                saved.getString("category"),
                saved.getString("sender"),
                saved.getString("text"),
                saved.getLong("time"));
    }

    /** What the backend gets: not the app's name, nor the exact time. */
    JSONObject toSend(String shortId, long now) throws JSONException {
        return new JSONObject()
                .put("id", shortId)
                .put("category", category)
                .put("sender", sender)
                .put("text", text)
                .put("minutesAgo", Math.max(0, (now - time) / 60_000));
    }
}
