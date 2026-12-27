package app.tarang;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.TimeUnit;
import okhttp3.MediaType;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.RequestBody;
import okhttp3.Response;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Talks to the Tarang backend. Every method blocks, so call it off the main thread. */
final class BulletinClient {

    /** A failure whose message the backend wrote for the listener. */
    static final class ServerException extends IOException {
        ServerException(String message) {
            super(message);
        }
    }

    private static final MediaType JSON = MediaType.get("application/json");
    private static final MediaType AUDIO = MediaType.get("audio/mp4");
    private static final MediaType PHOTO = MediaType.get("image/jpeg");

    private final OkHttpClient http = new OkHttpClient.Builder()
            .connectTimeout(10, TimeUnit.SECONDS)
            .readTimeout(70, TimeUnit.SECONDS)
            .build();

    /** `request` is what the listener asked for, or empty for all the news. `brief` sums up one story. */
    List<ScriptLine> write(String language, JSONArray stories, String request, boolean brief)
            throws IOException, JSONException {
        JSONObject body = new JSONObject()
                .put("language", language)
                .put("stories", stories)
                .put("request", request)
                .put("brief", brief);
        try (Response response = post("/bulletin", body)) {
            JSONArray lines = new JSONObject(response.body().string()).getJSONArray("lines");
            List<ScriptLine> result = new ArrayList<>();
            for (int i = 0; i < lines.length(); i++) {
                result.add(ScriptLine.from(lines.getJSONObject(i)));
            }
            return result;
        }
    }

    void speak(ScriptLine line, File target) throws IOException, JSONException {
        try (Response response = post("/speech", line.toJson())) {
            Files.copy(response.body().byteStream(), target.toPath(), StandardCopyOption.REPLACE_EXISTING);
        }
    }

    /** What the stories ask the listener to do. This can take most of a minute. */
    JSONArray todo(String language, JSONArray stories) throws IOException, JSONException {
        JSONObject body = new JSONObject().put("language", language).put("stories", stories);
        try (Response response = post("/todo", body)) {
            return new JSONObject(response.body().string()).getJSONArray("tasks");
        }
    }

    /** A reply and a calendar entry for one story. */
    JSONObject act(JSONObject story) throws IOException, JSONException {
        try (Response response = post("/act", new JSONObject().put("story", story))) {
            return new JSONObject(response.body().string());
        }
    }

    /** Sends a recording to /ask or /tell. */
    JSONObject listen(String path, File recording) throws IOException, JSONException {
        try (Response response = post(path, RequestBody.create(recording, AUDIO))) {
            return new JSONObject(response.body().string());
        }
    }

    /** The words in a photo. */
    JSONObject read(byte[] jpeg) throws IOException, JSONException {
        try (Response response = post("/read", RequestBody.create(jpeg, PHOTO))) {
            return new JSONObject(response.body().string());
        }
    }

    void cancelAll() {
        http.dispatcher().cancelAll();
    }

    private Response post(String path, JSONObject body) throws IOException {
        return post(path, RequestBody.create(body.toString(), JSON));
    }

    private Response post(String path, RequestBody body) throws IOException {
        Request request = new Request.Builder()
                .url(BuildConfig.BACKEND + path)
                .post(body)
                .build();
        Response response = http.newCall(request).execute();
        if (response.isSuccessful()) return response;
        try (response) {
            String message = new JSONObject(response.body().string())
                    .getJSONObject("error")
                    .getString("message");
            throw new ServerException(message);
        } catch (JSONException e) {
            throw new IOException("HTTP " + response.code(), e);
        }
    }
}
