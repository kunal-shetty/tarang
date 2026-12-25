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

    private final OkHttpClient http = new OkHttpClient.Builder()
            .connectTimeout(10, TimeUnit.SECONDS)
            .readTimeout(70, TimeUnit.SECONDS)
            .build();

    List<ScriptLine> write(String language, JSONArray stories) throws IOException, JSONException {
        JSONObject body = new JSONObject().put("language", language).put("stories", stories);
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

    void cancelAll() {
        http.dispatcher().cancelAll();
    }

    private Response post(String path, JSONObject body) throws IOException {
        Request request = new Request.Builder()
                .url(BuildConfig.BACKEND + path)
                .post(RequestBody.create(body.toString(), JSON))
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
