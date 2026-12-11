import { DateTime } from "luxon";
import { TaskVersion } from "./types";
import { wallTime } from "./recurrence";
export function scheduleSummary(v: TaskVersion): string {
  const r = v.schedule;
  const unit = (count: number, name: string) =>
    `${count} ${name}${count === 1 ? "" : "s"}`;
  const rhythm =
    r.kind === "once"
      ? "One time"
      : r.kind === "elapsed"
        ? `Every ${r.interval % 60 === 0 ? unit(r.interval / 60, "hour") : unit(r.interval, "minute")}`
        : r.kind === "days"
          ? r.interval === 1
            ? "Every day"
            : `Every ${r.interval} days`
          : `Every ${r.interval === 1 ? "week" : `${r.interval} weeks`} on ${r.weekdays.map((d) => ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][d - 1]).join(", ")}`;
  const start = wallTime(r.date, r.time, r.zone);
  const due = start.plus({ minutes: v.duration });
  const days = Math.round(
    due.startOf("day").diff(start.startOf("day"), "days").days,
  );
  const day =
    days === 0 ? "same day" : days === 1 ? "next day" : `${days} days later`;
  const reminder =
    v.reminder.method === "none"
      ? "No reminders."
      : `${v.reminder.method === "alarm" ? "Alarm" : "Notification"} ${v.reminder.at === "start" ? "at start" : v.reminder.lead === 0 ? "at due" : `${unit(v.reminder.lead, "minute")} before due`}${v.reminder.repeat ? `, then every ${unit(v.reminder.repeat, "minute")} until completed` : ", once"}.`;
  return `${rhythm}, starting ${start.toFormat("d LLL yyyy")} at ${r.time}. Due ${due.toFormat("HH:mm")} (${day}). ${reminder} Time zone: ${r.zone}.`;
}
export function windowSummary(
  at: number,
  duration: number,
  zone: string,
): string {
  const start = DateTime.fromMillis(at, { zone });
  const due = start.plus({ minutes: duration });
  return `${start.toFormat("ccc d LLL, HH:mm")} → ${due.toFormat(start.hasSame(due, "day") ? "HH:mm" : "ccc d LLL, HH:mm")}`;
}
