package app.tarang;

import android.app.Notification;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.os.Process;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import androidx.core.app.NotificationCompat;
import androidx.core.app.Person;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

/**
 * Turns notifications from chosen apps into stories. Everything else is ignored at the first line,
 * and private messages are dropped before anything is saved. Nothing here uses the internet.
 */
public final class NotificationReader extends NotificationListenerService {

    /** The end of a long chat is what matters. */
    private static final int MAX_MESSAGES = 5;
    private static final Set<String> NOT_NEWS = Set.of(
            Notification.CATEGORY_CALL, Notification.CATEGORY_TRANSPORT, Notification.CATEGORY_PROGRESS,
            Notification.CATEGORY_SERVICE, Notification.CATEGORY_SYSTEM, Notification.CATEGORY_ALARM,
            Notification.CATEGORY_NAVIGATION, Notification.CATEGORY_STATUS);

    private static NotificationReader connected;

    /** Looks again at what is showing now, for an app that was just switched on. */
    static void rescan() {
        if (connected != null) connected.readAll();
    }

    @Override
    public void onListenerConnected() {
        connected = this;
        // Keeps the widget's count right while the app itself is closed.
        Radio.get(this);
        readAll();
    }

    @Override
    public void onListenerDisconnected() {
        connected = null;
    }

    @Override
    public void onDestroy() {
        connected = null;
        super.onDestroy();
    }

    private void readAll() {
        StatusBarNotification[] showing = getActiveNotifications();
        if (showing == null) return;
        for (StatusBarNotification notification : showing) onNotificationPosted(notification);
    }

    @Override
    public void onNotificationPosted(StatusBarNotification posted) {
        String app = posted.getPackageName();
        if (!new ChosenApps(this).contains(app) || !posted.getUser().equals(Process.myUserHandle())) return;
        String label = label(app);
        // Checked here too, in case the list of blocked apps has grown since it was switched on.
        if (PrivacyFilter.isBlockedApp(app, label)) return;

        Notification notification = posted.getNotification();
        if (!isNews(posted, notification)) return;
        Story story = read(posted, notification, label);
        if (story != null) StoryStore.get(this).put(story, System.currentTimeMillis());
    }

    private static boolean isNews(StatusBarNotification posted, Notification notification) {
        boolean summary = (notification.flags & Notification.FLAG_GROUP_SUMMARY) != 0;
        boolean media = notification.extras.containsKey(Notification.EXTRA_MEDIA_SESSION);
        boolean secret = notification.visibility == Notification.VISIBILITY_SECRET;
        boolean notNews = notification.category != null && NOT_NEWS.contains(notification.category);
        return !summary && !media && !secret && !notNews && !posted.isOngoing();
    }

    private static Story read(StatusBarNotification posted, Notification notification, String label) {
        Bundle extras = notification.extras;
        String title = string(extras, Notification.EXTRA_TITLE);
        List<String> messages = new ArrayList<>();
        String sender = title.isEmpty() ? label : title;

        NotificationCompat.MessagingStyle chat =
                NotificationCompat.MessagingStyle.extractMessagingStyleFromNotification(notification);
        if (chat != null) {
            CharSequence group = chat.getConversationTitle();
            boolean isGroup = group != null && group.length() > 0;
            if (isGroup) sender = group.toString();
            for (NotificationCompat.MessagingStyle.Message message : chat.getMessages()) {
                Person person = message.getPerson();
                // Without a person, the message is the phone owner's own reply.
                if (person == null || person.getName() == null || message.getText() == null) continue;
                String name = person.getName().toString();
                addIfAllowed(messages, sender + " " + name, message.getText().toString(), isGroup ? name + ": " : "");
            }
        } else {
            String big = string(extras, Notification.EXTRA_BIG_TEXT);
            String text = string(extras, Notification.EXTRA_TEXT);
            addIfAllowed(messages, title, big.isEmpty() ? text : big, "");
        }
        if (messages.isEmpty()) return null;

        String name = PrivacyFilter.scrub(sender);
        List<String> last = messages.subList(Math.max(0, messages.size() - MAX_MESSAGES), messages.size());
        return new Story(
                posted.getKey(), posted.getPackageName(), category(notification.category),
                // A bare phone number leaves nothing to call the sender by.
                name.isEmpty() ? label : name, String.join("\n", last), posted.getPostTime());
    }

    private static void addIfAllowed(List<String> messages, String from, String text, String prefix) {
        if (PrivacyFilter.isPrivate(from, text)) return;
        String clean = PrivacyFilter.scrub(text);
        if (!clean.isEmpty()) messages.add(PrivacyFilter.scrub(prefix) + (prefix.isEmpty() ? "" : " ") + clean);
    }

    private static String category(String category) {
        if (category == null) return "app";
        return switch (category) {
            case Notification.CATEGORY_MESSAGE -> "chat";
            case Notification.CATEGORY_EMAIL -> "mail";
            case Notification.CATEGORY_EVENT, Notification.CATEGORY_REMINDER -> "calendar";
            case Notification.CATEGORY_PROMO, Notification.CATEGORY_RECOMMENDATION -> "promotion";
            case Notification.CATEGORY_SOCIAL -> "social";
            default -> "app";
        };
    }

    private String label(String app) {
        PackageManager packages = getPackageManager();
        try {
            return packages.getApplicationLabel(packages.getApplicationInfo(app, 0)).toString();
        } catch (PackageManager.NameNotFoundException e) {
            return app;
        }
    }

    private static String string(Bundle extras, String key) {
        CharSequence value = extras.getCharSequence(key);
        return value == null ? "" : value.toString().trim();
    }
}
