package app.tarang;

import static org.junit.Assert.assertEquals;

import java.time.ZonedDateTime;
import org.junit.Test;

public class ReminderTest {

    private static final ZonedDateTime NOON = ZonedDateTime.parse("2026-12-31T12:00+05:30[Asia/Kolkata]");

    @Test
    public void laterTodayIsToday() {
        assertEquals(NOON.plusHours(7), Reminder.next(NOON, 19));
    }

    @Test
    public void earlierIsTomorrow() {
        assertEquals(ZonedDateTime.parse("2027-01-01T08:00+05:30[Asia/Kolkata]"), Reminder.next(NOON, 8));
    }

    @Test
    public void aReminderThatJustRangWaitsADay() {
        assertEquals(NOON.plusDays(1), Reminder.next(NOON, 12));
    }
}
