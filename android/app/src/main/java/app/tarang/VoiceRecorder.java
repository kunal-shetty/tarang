package app.tarang;

import android.content.Context;
import android.media.MediaRecorder;
import android.os.Build;
import java.io.File;
import java.io.IOException;

/** Records one short clip to a private file. */
final class VoiceRecorder {

    private static final int MAX_MS = 10_000;

    private final Context context;
    private final File file;
    private MediaRecorder recorder;

    VoiceRecorder(Context context) {
        this.context = context;
        file = new File(context.getCacheDir(), "recording.m4a");
    }

    /** Calls `onLimit` on the main thread if the listener is still talking after ten seconds. */
    void start(Runnable onLimit) throws IOException {
        recorder = Build.VERSION.SDK_INT >= 31 ? new MediaRecorder(context) : new MediaRecorder();
        recorder.setAudioSource(MediaRecorder.AudioSource.VOICE_RECOGNITION);
        recorder.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
        recorder.setAudioEncoder(MediaRecorder.AudioEncoder.AAC);
        recorder.setAudioSamplingRate(16_000);
        recorder.setAudioEncodingBitRate(48_000);
        recorder.setMaxDuration(MAX_MS);
        recorder.setOutputFile(file.getPath());
        recorder.setOnInfoListener((source, what, extra) -> {
            if (what == MediaRecorder.MEDIA_RECORDER_INFO_MAX_DURATION_REACHED) onLimit.run();
        });
        recorder.prepare();
        recorder.start();
    }

    /** The loudest sound since the last call, from 0 to 32767. */
    int loudness() {
        return recorder == null ? 0 : recorder.getMaxAmplitude();
    }

    /** Returns the clip, or null if nothing usable was recorded. */
    File finish() {
        if (recorder == null) return null;
        try {
            recorder.stop();
            return file;
        } catch (RuntimeException e) {
            // Android throws this when stop follows start too quickly.
            discard();
            return null;
        } finally {
            release();
        }
    }

    void cancel() {
        if (recorder == null) return;
        release();
        discard();
    }

    void discard() {
        file.delete();
    }

    private void release() {
        recorder.release();
        recorder = null;
    }
}
