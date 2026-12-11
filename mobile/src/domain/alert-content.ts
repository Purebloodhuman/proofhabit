import { DateTime } from "luxon";
import { Occurrence, Settings, Reminder } from "./types";
export function alertContent(
  o: Occurrence,
  settings: Settings,
  platform: string,
) {
  const hidden = Boolean(
    settings.hideAllContent || (platform !== "android" && settings.hideContent),
  );
  const due = DateTime.fromMillis(o.due, {
    zone: o.snapshot.schedule.zone,
  }).toFormat("ccc d LLL, HH:mm");
  return {
    title: hidden ? "ProofHabit reminder" : o.snapshot.title,
    body: hidden
      ? "A habit is ready. Open ProofHabit to see it."
      : `Due ${due} · ${o.snapshot.schedule.zone}. ${o.snapshot.proof ? "Photo proof required." : "Complete when done."}`,
    categoryIdentifier: o.snapshot.proof ? "proofhabit" : "proofhabit-manual",
    hideLockScreen: settings.hideContent || Boolean(settings.hideAllContent),
  };
}
export function notificationFingerprint(
  o: Occurrence,
  settings: Settings,
  r: Reminder,
  platform: string,
): string {
  return JSON.stringify([
    "detailed-alert-v1",
    alertContent(o, settings, platform),
    r.fireAt,
    r.repeatMinutes,
    o.snapshot.reminder.method,
    settings.quietStart,
    settings.quietEnd,
    settings.zone,
  ]);
}
export function alarmFingerprint(
  o: Occurrence,
  settings: Settings,
  r: Reminder,
): string {
  return JSON.stringify([
    r.fireAt,
    r.repeatMinutes ?? 0,
    settings.quietStart,
    settings.quietEnd,
    settings.zone,
    settings.hideAllContent ? "ProofHabit alarm" : o.snapshot.title,
    o.snapshot.proof,
    o.snapshot.reminder.snooze,
    settings.hideContent,
    settings.hideAllContent,
    alertContent(o, settings, "android").body,
  ]);
}
