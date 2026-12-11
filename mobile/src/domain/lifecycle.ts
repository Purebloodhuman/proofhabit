import { DAY, Occurrence, PENDING, Status, Submission } from "./types";
export function latest(
  o: Occurrence,
  list: Submission[],
): Submission | undefined {
  return list
    .filter((s) => s.occurrenceId === o.id)
    .sort((a, b) => b.submittedAt - a.submittedAt)[0];
}
export function eligible(o: Occurrence, at: number): boolean {
  return (
    o.completedAt === undefined &&
    at >= o.start &&
    (effectiveExpiry(o) === undefined || at < effectiveExpiry(o)!)
  );
}
export function repeatsUntilCompleted(o: Occurrence): boolean {
  return (
    o.snapshot.reminder.method !== "none" && o.snapshot.reminder.repeat > 0
  );
}
export function effectiveExpiry(o: Occurrence): number | undefined {
  return repeatsUntilCompleted(o) ? undefined : o.expiry;
}
export function protectedAttempt(s: Submission, now: number): boolean {
  return PENDING.has(s.state) && now < s.protectionEndsAt;
}
export function status(o: Occurrence, list: Submission[], now: number): Status {
  if (o.completedAt !== undefined) return "completed";
  const s = latest(o, list);
  if (s && protectedAttempt(s, now)) return "pending";
  const expiry = effectiveExpiry(o);
  if (expiry !== undefined && now >= expiry) return "expired";
  if (now < o.start) return "upcoming";
  if (s?.result?.decision === "rejected" && s.state === "resolved")
    return "rejected";
  return now >= o.due ? "late" : "active";
}
export function applyResult(
  o: Occurrence,
  s: Submission,
  now: number,
): boolean {
  if (
    !PENDING.has(s.state) ||
    now >= s.protectionEndsAt ||
    !eligible(o, s.submittedAt)
  )
    return false;
  if (s.result?.decision === "verified") {
    o.completedAt = s.submittedAt;
    o.method = "ai";
    o.submissionId = s.id;
  }
  s.state = "resolved";
  return true;
}
export function imageDeadline(s: Submission): number {
  if (s.retention === "keep") return Infinity;
  if (s.result?.decision === "verified") return s.result.finishedAt;
  if (s.result) return Math.min(s.result.finishedAt + DAY, s.protectionEndsAt);
  return s.protectionEndsAt;
}
export const STATUS_LABEL: Record<Status, string> = {
  upcoming: "Upcoming",
  active: "Ready",
  late: "Late",
  completed: "Completed",
  expired: "Expired",
  pending: "Awaiting verification",
  rejected: "Verification failed",
};
