package expo.modules.proofhabitalarm;

import java.util.Calendar;
import java.util.TimeZone;

/** Pure calculation used by the native alarm scheduler and JVM regression harness. */
public final class AlarmTiming {
  public static long quiet(long time, int start, int end, String zone) {
    if (start < 0 || end < 0 || start == end) return time;
    Calendar local = Calendar.getInstance(TimeZone.getTimeZone(zone));
    local.setTimeInMillis(time);
    int clock = local.get(Calendar.HOUR_OF_DAY) * 60 + local.get(Calendar.MINUTE);
    boolean inside = start < end ? clock >= start && clock < end : clock >= start || clock < end;
    if (!inside) return time;
    if (start > end && clock >= start) local.add(Calendar.DAY_OF_MONTH, 1);
    local.set(Calendar.HOUR_OF_DAY, end / 60);
    local.set(Calendar.MINUTE, end % 60);
    local.set(Calendar.SECOND, 0);
    local.set(Calendar.MILLISECOND, 0);
    return local.getTimeInMillis();
  }
  public static long next(long anchor, long interval, long now, int start, int end, String zone) {
    if (interval < 0 || (interval > 0 && interval < 60000)) throw new IllegalArgumentException("Invalid interval");
    if (interval == 0 && anchor <= now) return 0;
    long next = anchor > now ? anchor : anchor + ((now - anchor) / interval + 1) * interval;
    return quiet(next, start, end, zone);
  }
}
