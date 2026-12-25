package app.tarang;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.ImageDecoder;
import android.net.Uri;
import android.os.Build;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;

/** Makes photos small enough to send, without the location and other details stored in them. */
final class Photos {

    static final class BadPhotoException extends IOException {
        BadPhotoException(String message, Throwable cause) {
            super(message, cause);
        }
    }

    /** Large enough for small print. */
    private static final int MAX_SIDE = 2000;

    private Photos() {}

    static byte[] shrink(Context context, Uri photo) throws BadPhotoException {
        try {
            Bitmap bitmap = Build.VERSION.SDK_INT >= 28 ? decode(context, photo) : decodeOld(context, photo);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            bitmap.compress(Bitmap.CompressFormat.JPEG, 85, out);
            bitmap.recycle();
            return out.toByteArray();
        } catch (IOException | RuntimeException e) {
            // Other apps supply the file, so it can be missing, private or not a photo at all.
            throw new BadPhotoException(context.getString(R.string.bad_photo), e);
        }
    }

    @androidx.annotation.RequiresApi(28)
    private static Bitmap decode(Context context, Uri photo) throws IOException {
        ImageDecoder.Source source = ImageDecoder.createSource(context.getContentResolver(), photo);
        return ImageDecoder.decodeBitmap(source, (decoder, info, unused) -> {
            decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
            int width = info.getSize().getWidth();
            int height = info.getSize().getHeight();
            float scale = Math.min(1f, (float) MAX_SIDE / Math.max(width, height));
            decoder.setTargetSize(
                    Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
        });
    }

    private static Bitmap decodeOld(Context context, Uri photo) throws IOException {
        BitmapFactory.Options options = new BitmapFactory.Options();
        options.inJustDecodeBounds = true;
        try (InputStream in = context.getContentResolver().openInputStream(photo)) {
            BitmapFactory.decodeStream(in, null, options);
        }
        options.inJustDecodeBounds = false;
        options.inSampleSize = 1;
        while (Math.max(options.outWidth, options.outHeight) / options.inSampleSize > MAX_SIDE) {
            options.inSampleSize *= 2;
        }
        try (InputStream in = context.getContentResolver().openInputStream(photo)) {
            Bitmap bitmap = BitmapFactory.decodeStream(in, null, options);
            if (bitmap == null) throw new IOException("Not a photo");
            return bitmap;
        }
    }
}
