package app.tarang;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import java.time.LocalDate;
import java.time.LocalDateTime;
import org.json.JSONObject;
import org.junit.Test;

public class ReadyTest {

    /** A Sunday. */
    private static final LocalDate TODAY = LocalDate.parse("2026-12-27");
    private static final LocalDateTime NOW = TODAY.atTime(15, 0);

    private static Ready event(String day, String time) throws Exception {
        return Ready.from(new JSONObject().put("reply", JSONObject.NULL).put("event", new JSONObject()
                .put("title", "Party").put("day", day).put("time", time).put("place", "")), TODAY);
    }

    @Test
    public void findsTheNextDayThatIsMeant() {
        assertEquals(TODAY, Ready.dateOf("today", TODAY));
        assertEquals(LocalDate.parse("2026-12-28"), Ready.dateOf("tomorrow", TODAY));
        assertEquals(LocalDate.parse("2027-01-01"), Ready.dateOf("friday", TODAY));
        assertEquals(LocalDate.parse("2027-01-03"), Ready.dateOf("sunday", TODAY));
        assertEquals(LocalDate.parse("2026-12-31"), Ready.dateOf("31", TODAY));
        assertEquals(LocalDate.parse("2027-01-05"), Ready.dateOf("5", TODAY));
        assertEquals(LocalDate.parse("2027-01-12"), Ready.dateOf("12-01", TODAY));
        assertEquals(LocalDate.parse("2027-03-31"), Ready.dateOf("31", LocalDate.parse("2027-02-01")));
    }

    @Test
    public void ringsAnHourBefore() throws Exception {
        assertEquals(LocalDateTime.parse("2026-12-31T19:00"), event("31", "20:00").alarm(NOW));
    }

    @Test
    public void ringsTheEveningBeforeIfThereIsNoTime() throws Exception {
        assertEquals(LocalDateTime.parse("2026-12-31T20:00"), event("friday", "").alarm(NOW));
    }

    @Test
    public void setsNoAlarmInThePast() throws Exception {
        assertNull(event("today", "15:30").alarm(NOW));
    }

    @Test
    public void onlyTheNextDayGoesToTheClock() {
        assertTrue(Alarms.isForClock(NOW.plusHours(23), NOW));
        assertFalse(Alarms.isForClock(NOW.plusHours(25), NOW));
    }

    @Test
    public void dropsADayNobodyCanRead() throws Exception {
        assertFalse(event("someday", "").hasEvent());
        assertTrue(event("40", "").isEmpty());
    }

    @Test
    public void keepsAReplyWithoutAnEvent() throws Exception {
        Ready ready = Ready.from(new JSONObject().put("reply", "Haan").put("event", JSONObject.NULL), TODAY);
        assertEquals("Haan", ready.reply());
        assertNull(ready.alarm(NOW));
    }
}
