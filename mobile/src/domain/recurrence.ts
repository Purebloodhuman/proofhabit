import { DateTime } from "luxon";
import { DAY, MINUTE, Occurrence, Schedule, Task, TaskVersion } from "./types";

// Luxon shifts nonexistent wall times forward. Choose the earliest offset in a fold.
export function wallTime(date: string, time: string, zone: string): DateTime {
  const dt = DateTime.fromISO(`${date}T${time}`, { zone });
  if (!dt.isValid)
    throw new Error("Choose a valid date, time, and IANA time zone.");
  return (
    dt.getPossibleOffsets().sort((a, b) => a.toMillis() - b.toMillis())[0] ?? dt
  );
}
export function starts(
  rule: Schedule,
  from: number,
  to: number,
  limit = 1000,
): number[] {
  const anchor = wallTime(rule.date, rule.time, rule.zone);
  const out: number[] = [];
  const accept = (time: number, ordinal: number) => {
    if (time < from || time >= to || (rule.count && ordinal >= rule.count))
      return;
    if (
      rule.until &&
      DateTime.fromMillis(time, { zone: rule.zone }).toISODate()! > rule.until
    )
      return;
    out.push(time);
  };
  if (rule.kind === "once") {
    accept(anchor.toMillis(), 0);
    return out;
  }
  if (rule.kind === "elapsed") {
    const step = Math.max(1, rule.interval) * MINUTE;
    let n = Math.max(0, Math.ceil((from - anchor.toMillis()) / step));
    while (out.length < limit && anchor.toMillis() + n * step < to) {
      if (rule.count && n >= rule.count) break;
      if (
        rule.until &&
        DateTime.fromMillis(anchor.toMillis() + n * step, {
          zone: rule.zone,
        }).toISODate()! > rule.until
      )
        break;
      accept(anchor.toMillis() + n * step, n++);
    }
    return out;
  }
  const baseDay = anchor.startOf("day");
  const firstDay = DateTime.fromMillis(
    Math.max(from - DAY, anchor.toMillis()),
    { zone: rule.zone },
  ).startOf("day");
  const startIndex = Math.max(
    0,
    Math.floor(firstDay.diff(baseDay, "days").days),
  );
  const untilDay = DateTime.fromMillis(to, { zone: rule.zone }).startOf("day");
  const endIndex = Math.ceil(untilDay.diff(baseDay, "days").days) + 1;
  const weekStart = baseDay.minus({ days: baseDay.weekday - 1 });
  const sortedDays = [...new Set(rule.weekdays)].sort((a, b) => a - b);
  const skippedFirst = sortedDays.filter((d) => d < baseDay.weekday).length;
  for (let i = startIndex; i <= endIndex && out.length < limit; i++) {
    const day = baseDay.plus({ days: i });
    let ordinal: number;
    if (rule.kind === "days") {
      if (i % rule.interval !== 0) continue;
      ordinal = i / rule.interval;
    } else {
      const weekIndex = Math.floor(day.diff(weekStart, "days").days / 7);
      if (weekIndex % rule.interval !== 0 || !sortedDays.includes(day.weekday))
        continue;
      ordinal =
        (weekIndex / rule.interval) * sortedDays.length +
        sortedDays.indexOf(day.weekday) -
        skippedFirst;
    }
    if (rule.count && ordinal >= rule.count) break;
    if (rule.until && day.toISODate()! > rule.until) break;
    accept(
      wallTime(day.toISODate()!, rule.time, rule.zone).toMillis(),
      ordinal,
    );
  }
  return out;
}
export function occurrence(
  taskId: string,
  v: TaskVersion,
  start: number,
): Occurrence {
  const due = start + v.duration * MINUTE;
  return {
    id: `${taskId}:${v.version}:${start}`,
    taskId,
    version: v.version,
    start,
    due,
    expiry:
      v.expiry === "open"
        ? undefined
        : due + (v.expiry === "grace" ? v.grace * MINUTE : 0),
    snapshot: v,
    intendedLocal: DateTime.fromMillis(start, {
      zone: v.schedule.zone,
    }).toISO()!,
  };
}
export function generate(
  task: Task,
  from: number,
  to: number,
  limit = 1000,
): Occurrence[] {
  const result: Occurrence[] = [];
  for (const v of task.versions) {
    const lower = Math.max(from, v.effectiveFrom);
    const upper = Math.min(to, v.effectiveUntil ?? Infinity);
    if (lower >= upper) continue;
    for (const time of starts(
      v.schedule,
      lower,
      upper,
      limit - result.length,
    )) {
      if (
        !task.periods.some((p) => p.start <= time && time < (p.end ?? Infinity))
      )
        continue;
      result.push(occurrence(task.id, v, time));
      if (result.length >= limit) return result;
    }
  }
  return result;
}
// Only the most recent window already in progress at creation can be adopted.
// The original start/due dates stay intact; older windows are never backfilled.
export function ongoingStart(
  v: TaskVersion,
  createdAt: number,
): number | undefined {
  const duration = v.duration * MINUTE;
  const lookback =
    v.schedule.kind === "elapsed"
      ? Math.min(duration, v.schedule.interval * MINUTE)
      : duration;
  const time = starts(v.schedule, createdAt - lookback, createdAt + 1, 32).at(
    -1,
  );
  return time !== undefined && time < createdAt && time + duration > createdAt
    ? time
    : undefined;
}
export function creationWindow(
  task: Task,
  now: number,
): Occurrence | undefined {
  const v = task.versions[0];
  const period = task.periods[0];
  if (
    !v ||
    task.state !== "active" ||
    now < task.createdAt ||
    v.effectiveFrom !== task.createdAt ||
    period?.start !== task.createdAt ||
    (period.end !== undefined && now >= period.end)
  )
    return undefined;
  const start = ongoingStart(v, task.createdAt);
  if (start === undefined || start + v.duration * MINUTE <= now)
    return undefined;
  return { ...occurrence(task.id, v, start), activationAt: now };
}
export function scheduleLabel(s: Schedule): string {
  if (s.kind === "once") return "One time";
  if (s.kind === "elapsed")
    return s.interval % 60 === 0
      ? `Every ${s.interval / 60} hours`
      : `Every ${s.interval} minutes`;
  if (s.kind === "days")
    return s.interval === 1 ? "Every day" : `Every ${s.interval} days`;
  const labels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  return `${s.interval > 1 ? `Every ${s.interval} weeks · ` : ""}${s.weekdays.map((d) => labels[d - 1]).join(", ")}`;
}
