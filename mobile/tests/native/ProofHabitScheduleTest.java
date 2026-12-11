import expo.modules.notifications.notifications.triggers.ProofHabitSchedule;
import java.time.ZonedDateTime;

public class ProofHabitScheduleTest {
  static long at(String value) { return ZonedDateTime.parse(value).toInstant().toEpochMilli(); }
  static void equal(long actual, long expected) {
    if (actual != expected) throw new AssertionError(actual + " != " + expected);
  }
  public static void main(String[] args) {
    long start = at("2026-10-04T08:00:00+08:00[Asia/Singapore]");
    long minute = 60000L;
    equal(ProofHabitSchedule.next(start, 30*minute, start-1, -1, -1, "Asia/Singapore"), start);
    // The 10,001st reminder still schedules; no due time or attempts counter exists.
    equal(ProofHabitSchedule.next(start, 30*minute, start+10000*30*minute, -1, -1, "Asia/Singapore"), start+10001*30*minute);
    equal(ProofHabitSchedule.next(start, 30*minute, start-1, 420, 500, "Asia/Singapore"), start+20*minute);
    equal(ProofHabitSchedule.next(start, 30*minute, start+20*minute, 420, 500, "Asia/Singapore"), start+30*minute);
    long night = at("2026-10-04T23:00:00+08:00[Asia/Singapore]");
    equal(ProofHabitSchedule.next(night, minute, night-1, 1320, 420, "Asia/Singapore"), at("2026-10-05T07:00:00+08:00[Asia/Singapore]"));
    // Quiet hours end at local wall time on a DST transition, not 24 elapsed hours later.
    long dst = at("2026-03-07T23:00:00-05:00[America/New_York]");
    equal(ProofHabitSchedule.next(dst, minute, dst-1, 1320, 420, "America/New_York"), at("2026-03-08T07:00:00-04:00[America/New_York]"));
    try { ProofHabitSchedule.next(start, 0, start, -1, -1, "UTC"); throw new AssertionError("Invalid interval accepted"); }
    catch (IllegalArgumentException expected) {}
    System.out.println("Native schedule checks passed: future anchor, 10,001 repeats, quiet hours, overnight, DST, interval validation.");
  }
}
