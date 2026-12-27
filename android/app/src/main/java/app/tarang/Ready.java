package app.tarang;

import java.time.DateTimeException;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.temporal.TemporalAdjusters;
import java.util.Locale;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * What Tara got ready for one message. Empty strings and nulls stand for nothing. `start` is when
 * the event begins, and is at midnight if `timed` is false.
 */
record Ready(String reply, String title, String place, LocalDateTime start, boolean timed) {

    /** An event without a time rings at 8 the evening before. */
    private static final int EVENING = 20;

    boolean hasEvent() {
        return start != null;
    }

    boolean isEmpty() {
        return reply.isEmpty() && !hasEvent();
    }

    /** An hour before, or the evening before. Null if that has already passed. */
    LocalDateTime alarm(LocalDateTime now) {
        if (!hasEvent()) return null;
        LocalDateTime alarm = timed ? start.minusHours(1) : start.minusDays(1).withHour(EVENING);
        return alarm.isAfter(now) ? alarm : null;
    }

    static Ready from(JSONObject answer, LocalDate today) throws JSONException {
        String reply = answer.isNull("reply") ? "" : answer.getString("reply");
        if (answer.isNull("event")) return new Ready(reply, "", "", null, false);
        JSONObject event = answer.getJSONObject("event");
        String time = event.getString("time");
        try {
            LocalDate day = dateOf(event.getString("day"), today);
            return new Ready(reply, event.getString("title"), event.getString("place"),
                    day.atTime(time.isEmpty() ? LocalTime.MIDNIGHT : LocalTime.parse(time)), !time.isEmpty());
        } catch (DateTimeException | IllegalArgumentException e) {
            // A day nobody can read is worse in a calendar than no day.
            return new Ready(reply, "", "", null, false);
        }
    }

    /** The next date that "today", "friday", "31" or "05-01" (5 January) means. */
    static LocalDate dateOf(String day, LocalDate today) {
        if (day.equals("today")) return today;
        if (day.equals("tomorrow")) return today.plusDays(1);
        if (!Character.isDigit(day.charAt(0))) {
            return today.with(TemporalAdjusters.next(DayOfWeek.valueOf(day.toUpperCase(Locale.ROOT))));
        }
        String[] parts = day.split("-");
        int date = Integer.parseInt(parts[0]);
        int month = parts.length > 1 ? Integer.parseInt(parts[1]) : 0;
        // Some months have no 31st, and those are passed over.
        for (int ahead = 0; ahead < 24; ahead++) {
            LocalDate first = today.withDayOfMonth(1).plusMonths(ahead);
            if (date > first.lengthOfMonth() || month > 0 && first.getMonthValue() != month) continue;
            LocalDate found = first.withDayOfMonth(date);
            if (!found.isBefore(today)) return found;
        }
        throw new DateTimeException("No such day: " + day);
    }
}
