package app.tarang;

import android.content.Intent;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.TextView;
import java.util.List;

/** Every message that would go into the next bulletin. */
public final class NewsScreen extends Screen {

    private List<Story> shown;

    public NewsScreen() {
        super(R.layout.screen_news);
    }

    @Override
    void ready() {
        shown = null;
        onTap(R.id.choose_apps, () -> startActivity(new Intent(requireContext(), AppsActivity.class)));
    }

    @Override
    void draw() {
        List<Story> stories = radio.stories();
        this.<TextView>find(R.id.lede).setText(stories.isEmpty()
                ? R.string.no_news
                : radio.isSample() ? R.string.news_sample : R.string.news_lede);
        if (stories.equals(shown)) return;
        shown = stories;
        ViewGroup list = find(R.id.stories);
        list.removeAllViews();
        for (Story story : stories) {
            View slip = LayoutInflater.from(getContext()).inflate(R.layout.story, list, false);
            slip.<TextView>findViewById(R.id.story_sender).setText(story.sender());
            slip.<TextView>findViewById(R.id.story_time).setText(Print.ago(requireContext(), story.time()));
            slip.<TextView>findViewById(R.id.story_text).setText(story.text());
            slip.findViewById(R.id.story_do).setOnClickListener(view -> DoSheet.open(host(), story));
            list.addView(slip);
        }
    }
}
