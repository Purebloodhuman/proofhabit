import { test } from "node:test";
import assert from "node:assert/strict";
import { DateTime } from "luxon";
import { freshState, TaskVersion, MINUTE } from "../src/domain/types";
import { occurrence } from "../src/domain/recurrence";
import { planReminders } from "../src/domain/reminders";
import {
  alertContent,
  notificationFingerprint,
} from "../src/domain/alert-content";
import { taskAlertSummary, AlertSnapshot } from "../src/domain/alert-summary";
const now = DateTime.fromISO("2026-10-15T15:00", {
  zone: "Asia/Singapore",
}).toMillis();
function fixture() {
  const state = freshState();
  for (const id of ["water", "lesson"]) {
    const v: TaskVersion = {
      version: 1,
      effectiveFrom: now,
      title: id === "water" ? "Drink water" : "Duolingo",
      description: "",
      evidence: "",
      proof: false,
      retention: "delete",
      duration: 60,
      expiry: "open",
      grace: 0,
      schedule: {
        kind: "days",
        date: "2026-10-15",
        time: "15:10",
        zone: "Asia/Singapore",
        interval: 1,
        weekdays: [],
      },
      reminder: {
        method: "notification",
        at: "start",
        lead: 0,
        repeat: 30,
        snooze: 10,
      },
    };
    state.tasks.push({
      id,
      state: "active",
      createdAt: now,
      versions: [v],
      periods: [{ start: now }],
    });
    state.occurrences.push(occurrence(id, v, now + 10 * MINUTE));
  }
  const planned = planReminders(state, now, 200);
  const status: AlertSnapshot = {
    enabled: true,
    channelBlocked: false,
    checkedAt: now,
    alarms: { rows: [] },
    notifications: planned.map((r) => ({
      id: r.id,
      next: now + 10 * MINUTE,
      fingerprint: notificationFingerprint(
        state.occurrences.find((o) => o.id === r.occurrenceId)!,
        state.settings,
        r,
        "android",
      ),
      error: "",
    })),
  };
  return { state, planned, status };
}
test("Android shows detailed habits while retaining separate lock-screen privacy", () => {
  const { state } = fixture();
  const o = state.occurrences[0];
  const result = alertContent(o, state.settings, "android");
  assert.equal(result.title, "Drink water");
  assert.match(result.body, /16:10/);
  assert.equal(result.hideLockScreen, true);
  assert.equal(result.categoryIdentifier, "proofhabit-manual");
  o.snapshot.proof = true;
  assert.equal(
    alertContent(o, state.settings, "android").categoryIdentifier,
    "proofhabit",
  );
  state.settings.hideAllContent = true;
  assert.doesNotMatch(
    JSON.stringify(alertContent(o, state.settings, "android")),
    /Drink water|16:10/,
  );
});
test("simultaneous habits retain independent notification schedules and confirmations", () => {
  const { state, planned, status } = fixture();
  assert.equal(planned.length, 2);
  assert.equal(planned[0].fireAt, planned[1].fireAt);
  assert.notEqual(planned[0].id, planned[1].id);
  assert.equal(
    taskAlertSummary(state, "water", status, "android").verified,
    true,
  );
  assert.match(
    taskAlertSummary(state, "lesson", status, "android").message,
    /Next notification/,
  );
  status.notifications[0].fingerprint = "old-one-minute-timer";
  assert.equal(
    taskAlertSummary(state, "water", status, "android").verified,
    false,
  );
  assert.equal(
    taskAlertSummary(state, "lesson", status, "android").verified,
    true,
  );
});
test("blocked or stale schedules never claim successful reminder replacement", () => {
  const { state, status } = fixture();
  status.enabled = false;
  assert.equal(
    taskAlertSummary(state, "water", status, "android").verified,
    false,
  );
  status.enabled = true;
  state.occurrences[0].completedAt = now;
  assert.equal(
    taskAlertSummary(state, "water", status, "android").verified,
    false,
  );
  status.notifications = status.notifications.filter(
    (n) => !n.id.startsWith("ph:water:"),
  );
  assert.match(
    taskAlertSummary(state, "water", status, "android").message,
    /No upcoming reminder/,
  );
});
