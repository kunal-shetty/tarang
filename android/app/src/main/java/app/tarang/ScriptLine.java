package app.tarang;

import org.json.JSONException;
import org.json.JSONObject;

/** One line of the bulletin, with the signature the backend needs before it will voice it. */
record ScriptLine(String text, String language, long expires, String signature) {

    static ScriptLine from(JSONObject json) throws JSONException {
        return new ScriptLine(
                json.getString("text"),
                json.getString("language"),
                json.getLong("expires"),
                json.getString("signature"));
    }

    JSONObject toJson() throws JSONException {
        return new JSONObject()
                .put("text", text)
                .put("language", language)
                .put("expires", expires)
                .put("signature", signature);
    }
}
