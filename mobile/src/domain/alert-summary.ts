import { DateTime } from "luxon";
import { AppState } from "./types";
import { planReminders } from "./reminders";
import { alarmFingerprint, notificationFingerprint } from "./alert-content";
export interface AlertSnapshot {
  enabled: boolean;
  channelBlocked: boolean;
  checkedAt: number;
  access?: { exact: boolean };
  notifications: {
    id: string;
    next: number | null;
    fingerprint: string;
    error: string;
  }[];
  alarms: {
    rows: {
      id: string;
      next: number;
      fingerprint: string;
      registered: boolean;
      ringing: boolean;
      pendingComplete: boolean;
    }[];
  };
}
export function taskAlertSummary(
  state: AppState,
  taskId: string,
  status: AlertSnapshot,
  platform: string,
) {
  const now = status.checkedAt;
  const prefix = `ph:${taskId}:`;
  const planned = planReminders(
    state,
    now,
    platform === "ios" ? 60 : 200,
  ).filter((r) => r.id.startsWith(prefix));
  const alarms = status.alarms.rows.filter((r) => r.id.startsWith(prefix));
  const notifications = status.notifications.filter((r) =>
    r.id.startsWith(prefix),
  );
  const actual = [...alarms, ...notifications];
  if (!planned.length && !actual.length)
    return {
      verified: true,
      message:
        state.tasks.find((t) => t.id === taskId)?.versions.at(-1)?.reminder
          .method === "none"
          ? "Reminders are off for this habit."
          : "No upcoming reminder is saved for this habit.",
    };
  const expected = new Map(
    planned.map((r) => {
      const o = state.occurrences.find((o) => o.id === r.occurrenceId)!;
      return [
        r.id,
        o.snapshot.reminder.method === "alarm"
          ? alarmFingerprint(o, state.settings, r)
          : notificationFingerprint(o, state.settings, r, platform),
      ];
    }),
  );
  const stale = actual.some(
    (r) => (r.next || 0) > now && expected.get(r.id) !== r.fingerprint,
  );
  const verified =
    !stale &&
    planned.every((r) =>
      actual.some((a) => a.id === r.id && a.fingerprint === expected.get(r.id)),
    );
  if (
    actual.some(
      (a) =>
        a.next !== null &&
        a.next > 0 &&
        a.next <= now &&
        !("ringing" in a && a.ringing),
    )
  )
    return {
      verified: false,
      message:
        "A saved reminder is overdue. Open Reminder status and check & repair.",
    };
  if (!status.enabled || status.channelBlocked)
    return {
      verified: false,
      message:
        "Reminders are blocked. Check notification permissions in Settings.",
    };
  if (alarms.some((a) => a.next > 0) && !status.access?.exact)
    return {
      verified: false,
      message:
        "Alarm timing needs permission. Open Reminder status in Settings.",
    };
  if (!verified || alarms.some((a) => a.next > now && !a.registered))
    return {
      verified: false,
      message:
        "Reminder update could not be confirmed. Open Reminder status and check & repair.",
    };
  if (alarms.some((a) => a.ringing))
    return {
      verified: true,
      message: "An alarm for this habit is ringing now.",
    };
  const next = actual
    .filter((a) => (a.next || 0) > now)
    .sort((a, b) => a.next! - b.next!)[0];
  if (!next)
    return {
      verified,
      message: notifications.some((n) => n.error)
        ? "Reminder saved; next time is unavailable on this platform."
        : "No upcoming reminder is saved for this habit.",
    };
  const zone = DateTime.local().zoneName;
  const at = DateTime.fromMillis(next.next!, { zone });
  const today = DateTime.fromMillis(now, { zone });
  const day = at.hasSame(today, "day")
    ? "today"
    : at.hasSame(today.plus({ days: 1 }), "day")
      ? "tomorrow"
      : at.toFormat("ccc d LLL");
  const method = alarms.some((a) => a.id === next.id)
    ? "alarm"
    : "notification";
  return {
    verified,
    message: `Next ${method}: ${day} at ${at.toFormat("HH:mm:ss")} (${zone}).`,
  };
}
