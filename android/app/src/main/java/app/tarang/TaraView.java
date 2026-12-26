package app.tarang;

import android.animation.ValueAnimator;
import android.content.Context;
import android.content.res.TypedArray;
import android.graphics.Canvas;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;
import android.os.SystemClock;
import android.util.AttributeSet;
import android.view.View;

/** Tara, drawn as in ic_tara.xml, but alive: she blinks, tunes, talks and hops. */
public final class TaraView extends View {

    /** Her drawing's own size, from its viewBox. */
    private static final float WIDTH = 84;
    private static final float HEIGHT = 80;
    private static final int RAYS = 24;
    private static final long HOP_MS = 600;

    private final Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint line = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint darkRay = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint lightRay = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF box = new RectF();
    private final Path handle = new Path();
    private final Path mouth = new Path();
    private final boolean rays;
    private Radio.State state = Radio.State.WAITING;
    private long hopAt = -HOP_MS;
    private boolean moving;

    public TaraView(Context context, AttributeSet attributes) {
        super(context, attributes);
        TypedArray values = context.obtainStyledAttributes(attributes, R.styleable.TaraView);
        rays = values.getBoolean(R.styleable.TaraView_rays, false);
        values.recycle();
        line.setStyle(Paint.Style.STROKE);
        handle.moveTo(36, 30);
        handle.lineTo(36, 18);
        handle.lineTo(72, 18);
        handle.lineTo(72, 30);
        mouth.moveTo(45, 72);
        mouth.lineTo(63, 72);
        mouth.arcTo(45, 64, 63, 80, 0, 180, false);
        mouth.close();
    }

    void setState(Radio.State next) {
        if (state == next) return;
        state = next;
        invalidate();
    }

    void hop() {
        hopAt = SystemClock.uptimeMillis();
        invalidate();
    }

    @Override
    public void onVisibilityAggregated(boolean visible) {
        super.onVisibilityAggregated(visible);
        // She stands still when nobody can see her, or when animations are off in Android's settings.
        moving = visible && ValueAnimator.areAnimatorsEnabled();
        invalidate();
    }

    @Override
    protected void onSizeChanged(int width, int height, int oldWidth, int oldHeight) {
        if (width == 0 || height == 0) return;
        darkRay.setShader(fading(width, height, R.color.ray));
        lightRay.setShader(fading(width, height, R.color.ray_light));
    }

    /** The beams fade out before they reach any edge, so the glow is as wide and as high as the view. */
    private Shader fading(int width, int height, int color) {
        int solid = getContext().getColor(color);
        RadialGradient glow = new RadialGradient(0, 0, 1,
                new int[] {solid, solid, solid & 0x00FFFFFF}, new float[] {0, 0.4f, 0.98f}, Shader.TileMode.CLAMP);
        Matrix stretch = new Matrix();
        stretch.setScale(width / 2f, height / 2f);
        stretch.postTranslate(width / 2f, height / 2f);
        glow.setLocalMatrix(stretch);
        return glow;
    }

    @Override
    protected void onDraw(Canvas canvas) {
        float now = moving ? SystemClock.uptimeMillis() / 1000f : 1;
        if (rays) drawRays(canvas, now);
        float scale = Math.min(getWidth() * (rays ? 0.5f : 1) / WIDTH, getHeight() * (rays ? 0.7f : 1) / HEIGHT);
        canvas.save();
        canvas.translate(getWidth() / 2f, (getHeight() + HEIGHT * scale) / 2);
        if (moving) move(canvas, now, scale);
        canvas.scale(scale, scale);
        // From here on, in the drawing's own units.
        canvas.translate(-54, -92);
        if (moving && state == Radio.State.ON_AIR) drawWaves(canvas, now);
        drawTara(canvas, now);
        canvas.restore();
        if (moving) postInvalidateOnAnimation();
    }

    private void drawRays(Canvas canvas, float now) {
        float radius = Math.max(getWidth(), getHeight());
        float x = getWidth() / 2f;
        float y = getHeight() / 2f;
        box.set(x - radius, y - radius, x + radius, y + radius);
        float turn = now * 2.5f % 360;
        for (int i = 0; i < RAYS; i++) {
            canvas.drawArc(box, turn + i * 360f / RAYS, 360f / RAYS, true, i % 2 == 0 ? darkRay : lightRay);
        }
    }

    /** Moves the whole of her, around the middle of her feet. */
    private void move(Canvas canvas, float now, float scale) {
        float hop = (SystemClock.uptimeMillis() - hopAt) / (float) HOP_MS;
        if (hop < 1) canvas.translate(0, (float) -Math.sin(hop * Math.PI) * 14 * scale);
        switch (state) {
            case LISTENING -> canvas.rotate(4 * wave(now, 3.2f));
            case TUNING -> canvas.rotate(1.2f * wave(now, 0.3f));
            case ON_AIR -> canvas.rotate(2.2f * wave(now, 2.2f));
            default -> canvas.scale(1, 1 + 0.012f * wave(now, 3.6f));
        }
    }

    private void drawWaves(Canvas canvas, float now) {
        line.setStrokeWidth(1.6f);
        for (int i = 0; i < 3; i++) {
            float age = (now / 2.1f + i / 3f) % 1;
            line.setColor(getContext().getColor(R.color.body));
            line.setAlpha(Math.round(200 * (1 - age)));
            canvas.drawCircle(54, 56, 44 + 26 * age, line);
        }
        line.setAlpha(255);
    }

    private void drawTara(Canvas canvas, float now) {
        line.setColor(getContext().getColor(R.color.ink));
        line.setStrokeWidth(5);
        canvas.drawPath(handle, line);
        box(canvas, 14, 30, 94, 90, 8, R.color.body, 3);
        box(canvas, 22, 37, 86, 48, 0, R.color.dial, 2);
        float needle = moving && state == Radio.State.TUNING ? 53 + 28 * wave(now, 2.8f) : 42;
        fill.setColor(getContext().getColor(R.color.body));
        canvas.drawRect(needle, 38, needle + 2, 47, fill);
        box(canvas, 22, 53, 86, 83, 0, R.color.cream, 2);

        float open = state == Radio.State.PROBLEM ? 0.25f : moving && now % 5.2f < 0.14f ? 0.1f : 1;
        fill.setColor(getContext().getColor(R.color.ink));
        canvas.drawOval(34, 63 - 5 * open, 44, 63 + 5 * open, fill);
        canvas.drawOval(64, 63 - 5 * open, 74, 63 + 5 * open, fill);

        float talk = moving && state == Radio.State.ON_AIR ? 0.65f + 0.35f * wave(now, 0.56f) : 1;
        canvas.save();
        canvas.scale(1, talk, 54, 72);
        fill.setColor(getContext().getColor(R.color.deep));
        canvas.drawPath(mouth, fill);
        canvas.restore();
    }

    private void box(Canvas canvas, float left, float top, float right, float bottom, float round, int color, float ink) {
        fill.setColor(getContext().getColor(color));
        canvas.drawRoundRect(left, top, right, bottom, round, round, fill);
        line.setStrokeWidth(ink);
        canvas.drawRoundRect(left, top, right, bottom, round, round, line);
    }

    /** From -1 to 1 and back in `seconds`. */
    private static float wave(float now, float seconds) {
        return (float) Math.sin(now % seconds / seconds * 2 * Math.PI);
    }
}
