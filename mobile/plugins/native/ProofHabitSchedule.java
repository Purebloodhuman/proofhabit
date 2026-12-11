package expo.modules.notifications.notifications.triggers;

import java.util.Calendar;
import java.util.TimeZone;

/** Pure scheduling calculation, also tested on the JVM without Android. */
public final class ProofHabitSchedule {
  public static long next(long anchor, long interval, long now, int quietStart, int quietEnd, String zone) {
    if (interval <= 0) throw new IllegalArgumentException("Interval must be positive");
    long next = anchor > now ? anchor : anchor + ((now - anchor) / interval + 1) * interval;
    if (quietStart < 0 || quietEnd < 0 || quietStart == quietEnd) return next;
    Calendar local = Calendar.getInstance(TimeZone.getTimeZone(zone));
    local.setTimeInMillis(next);
    int clock = local.get(Calendar.HOUR_OF_DAY) * 60 + local.get(Calendar.MINUTE);
    boolean inside = quietStart < quietEnd ? clock >= quietStart && clock < quietEnd : clock >= quietStart || clock < quietEnd;
    if (!inside) return next;
    if (quietStart > quietEnd && clock >= quietStart) local.add(Calendar.DAY_OF_MONTH, 1);
    local.set(Calendar.HOUR_OF_DAY, quietEnd / 60);
    local.set(Calendar.MINUTE, quietEnd % 60);
    local.set(Calendar.SECOND, 0);
    local.set(Calendar.MILLISECOND, 0);
    return local.getTimeInMillis();
  }
}
