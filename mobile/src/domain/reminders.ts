import { DateTime } from "luxon";
import { AppState, MINUTE, Reminder } from "./types";
export function syncReminderPolicies(state: AppState, now: number): void {
  for (const o of state.occurrences) {
    if (o.completedAt !== undefined || o.start > now) continue;
    const latest = state.tasks.find((t) => t.id === o.taskId)?.versions.at(-1);
    if (!latest || latest.version <= o.version) continue;
    const key = (p: typeof latest.reminder) =>
      JSON.stringify([p.method, p.at, p.lead, p.repeat, p.snooze]);
    if (key(latest.reminder) === key(o.snapshot.reminder)) continue;
    o.snapshot.reminder = { ...latest.reminder };
    o.reminderEditedAt = now;
    state.reminders = state.reminders.filter((r) => r.occurrenceId !== o.id);
  }
}
export function quietShift(time: number, state: AppState): number {
  const { quietStart: a, quietEnd: b, zone } = state.settings;
  if (!a || !b || a === b) return time;
  const local = DateTime.fromMillis(time, { zone }),
    clock = local.toFormat("HH:mm");
  if (!(a < b ? clock >= a && clock < b : clock >= a || clock < b)) return time;
  const [hour, minute] = b.split(":").map(Number);
  let end = local.set({ hour, minute, second: 0, millisecond: 0 });
  if (end.toMillis() <= time) end = end.plus({ days: 1 });
  return end.toMillis();
}
// One persistent native request per occurrence, rather than a finite list of attempts.
export function planReminders(
  state: AppState,
  now: number,
  budget: number,
): Reminder[] {
  const all: Reminder[] = [];
  for (const o of state.occurrences) {
    if (o.completedAt !== undefined) continue;
    const task = state.tasks.find((t) => t.id === o.taskId);
    if (!task || (o.start > now && task.state !== "active")) continue;
    const p = o.snapshot.reminder;
    if (p.method === "none") continue;
    const scheduledFirst =
      p.at === "start" ? o.start : Math.max(o.start, o.due - p.lead * MINUTE);
    const first = Math.max(
      scheduledFirst,
      o.activationAt === undefined ? scheduledFirst : o.activationAt + 5000,
      o.reminderEditedAt === undefined
        ? scheduledFirst
        : o.reminderEditedAt + (p.repeat ? p.repeat * MINUTE : 5000),
    );
    const snooze = state.reminders
      .filter((r) => r.occurrenceId === o.id && r.kind === "snooze")
      .sort((a, b) => b.fireAt - a.fireAt)[0];
    const anchor = snooze?.fireAt ?? first;
    if (!p.repeat) {
      if (anchor <= now || (o.expiry !== undefined && now >= o.expiry))
        continue;
      all.push({
        id: `ph:${o.id}:once`,
        occurrenceId: o.id,
        fireAt: quietShift(anchor, state),
        ordinal: 0,
        kind: snooze ? "snooze" : "initial",
      });
    } else {
      all.push({
        id: `ph:${o.id}:loop`,
        occurrenceId: o.id,
        fireAt: anchor,
        repeatMinutes: p.repeat,
        ordinal: 0,
        kind: snooze ? "snooze" : "repeat",
      });
    }
  }
  return all.sort((a, b) => a.fireAt - b.fireAt).slice(0, budget);
}
