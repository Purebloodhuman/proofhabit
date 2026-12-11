import { test } from "node:test";
import assert from "node:assert/strict";
import { DateTime } from "luxon";
import { gcm } from "@noble/ciphers/aes";
import {
  starts,
  wallTime,
  generate,
  occurrence,
  creationWindow,
  ongoingStart,
} from "../src/domain/recurrence";
import {
  applyResult,
  eligible,
  imageDeadline,
  status,
} from "../src/domain/lifecycle";
import { planReminders } from "../src/domain/reminders";
import { scheduleSummary, windowSummary } from "../src/domain/schedule-summary";
import { normalize } from "../src/domain/verification";
import {
  DAY,
  MINUTE,
  Schedule,
  Submission,
  TaskVersion,
  freshState,
} from "../src/domain/types";
const start = DateTime.fromISO("2026-10-04T08:00:00", {
  zone: "Asia/Singapore",
}).toMillis();
const version: TaskVersion = {
  version: 1,
  effectiveFrom: start,
  title: "Water",
  description: "Drink water",
  evidence: "Visible glass of water",
  proof: true,
  retention: "delete",
  duration: 30,
  expiry: "grace",
  grace: 30,
  schedule: {
    kind: "elapsed",
    date: "2026-10-04",
    time: "08:00",
    zone: "Asia/Singapore",
    interval: 120,
    weekdays: [],
  },
  reminder: {
    method: "notification",
    at: "start",
    lead: 0,
    repeat: 0,
    max: 3,
    snooze: 10,
    stop: "due",
  },
};
const attempt = (): Submission => ({
  id: "s",
  occurrenceId: "t:1:" + start,
  submittedAt: start + 10 * MINUTE,
  protectionEndsAt: start + 10 * MINUTE + 7 * DAY,
  provider: "gemini",
  model: "test",
  retention: "delete",
  imageId: "s",
  source: "camera",
  state: "queued",
  attempts: 0,
  nextAttemptAt: start,
});
test("schedule summaries distinguish same-day and overnight deadlines", () => {
  const allDay = {
    ...version,
    duration: 1439,
    schedule: {
      ...version.schedule,
      kind: "days" as const,
      interval: 1,
      time: "00:00",
    },
    reminder: { ...version.reminder, repeat: 30 },
  };
  assert.match(scheduleSummary(allDay), /Due 23:59 \(same day\)/);
  assert.match(scheduleSummary(allDay), /every 30 minutes until completed/);
  const overnight = {
    ...allDay,
    duration: 120,
    schedule: { ...allDay.schedule, time: "23:00" },
  };
  assert.match(scheduleSummary(overnight), /Due 01:00 \(next day\)/);
});
test("completion preview follows the habit zone and displays next-day dates", () => {
  const at = wallTime("2026-10-04", "23:00", "Asia/Singapore").toMillis();
  assert.equal(
    windowSummary(at, 120, "Asia/Singapore"),
    "Sun 4 Oct, 23:00 → Mon 5 Oct, 01:00",
  );
  assert.equal(windowSummary(at, 120, "UTC"), "Sun 4 Oct, 15:00 → 17:00");
});
test("custom weekly summaries retain chosen weekdays and disabled reminders", () => {
  const weekly = {
    ...version,
    schedule: {
      ...version.schedule,
      kind: "weeks" as const,
      interval: 2,
      weekdays: [1, 5],
    },
    reminder: { ...version.reminder, method: "none" as const },
  };
  assert.match(scheduleSummary(weekly), /Every 2 weeks on Mon, Fri/);
  assert.match(scheduleSummary(weekly), /No reminders/);
});
test("elapsed occurrences are separate and capped by count, including overnight", () => {
  const rule = { ...version.schedule, count: 4 };
  assert.deepEqual(starts(rule, start, start + DAY), [
    start,
    start + 120 * MINUTE,
    start + 240 * MINUTE,
    start + 360 * MINUTE,
  ]);
  assert.equal(
    occurrence("t", version, start).id ===
      occurrence("t", version, start + MINUTE).id,
    false,
  );
});
test("calendar daily rule preserves wall clock across DST", () => {
  const rule: Schedule = {
    kind: "days",
    date: "2026-03-07",
    time: "09:00",
    zone: "America/New_York",
    interval: 1,
    weekdays: [],
  };
  const values = starts(
    rule,
    DateTime.fromISO("2026-03-07", { zone: rule.zone }).toMillis(),
    DateTime.fromISO("2026-03-10", { zone: rule.zone }).toMillis(),
  );
  assert.equal(values.length, 3);
  assert.equal(values[1] - values[0], 23 * 60 * MINUTE);
  assert.ok(
    values.every((x) => DateTime.fromMillis(x, { zone: rule.zone }).hour === 9),
  );
});
test("DST gap moves forward and fold chooses earlier instant once", () => {
  assert.equal(
    wallTime("2026-03-08", "02:30", "America/New_York").toFormat("HH:mm"),
    "03:30",
  );
  assert.equal(
    wallTime("2026-11-01", "01:30", "America/New_York").offset,
    -240,
  );
  assert.equal(
    wallTime("2026-10-04", "02:15", "Australia/Lord_Howe").toFormat("HH:mm"),
    "02:45",
  );
});
test("weekdays anchor/count and inclusive until date", () => {
  const rule: Schedule = {
    kind: "weeks",
    date: "2026-10-07",
    time: "19:00",
    zone: "Asia/Singapore",
    interval: 1,
    weekdays: [1, 3, 5],
    count: 3,
  };
  const result = starts(
    rule,
    wallTime("2026-10-07", "00:00", rule.zone).toMillis(),
    start + 20 * DAY,
  );
  assert.deepEqual(
    result.map((x) => DateTime.fromMillis(x, { zone: rule.zone }).toISODate()),
    ["2026-10-07", "2026-10-09", "2026-10-12"],
  );
  assert.equal(
    starts(
      { ...rule, count: undefined, until: "2026-10-09" },
      start,
      start + 20 * DAY,
    ).length,
    2,
  );
});
test("pause periods and schedule edits preserve started occurrences", () => {
  const task = {
    id: "t",
    state: "active" as const,
    createdAt: start,
    versions: [
      { ...version, effectiveUntil: start + DAY },
      { ...version, version: 2, effectiveFrom: start + DAY },
    ],
    periods: [{ start, end: start + 240 * MINUTE }, { start: start + DAY }],
  };
  const all = generate(task, start, start + 2 * DAY);
  assert.equal(all.filter((o) => o.version === 1).length, 2);
  assert.ok(
    all.filter((o) => o.version === 2).every((o) => o.start >= start + DAY),
  );
});
test("midnight daily window adopts today at creation and reminds promptly, once", () => {
  const midnight = wallTime("2026-10-04", "00:00", "Asia/Singapore").toMillis();
  const created = midnight + 21 * 60 * MINUTE;
  const v: TaskVersion = {
    ...version,
    effectiveFrom: created,
    duration: 1439,
    schedule: { ...version.schedule, kind: "days", time: "00:00", interval: 1 },
    reminder: { ...version.reminder, repeat: 30 },
  };
  const task = {
    id: "new",
    state: "active" as const,
    createdAt: created,
    versions: [v],
    periods: [{ start: created }],
  };
  const o = creationWindow(task, created)!;
  assert.equal(o.start, midnight);
  assert.equal(o.due, midnight + 1439 * MINUTE);
  assert.equal(o.activationAt, created);
  const state = freshState();
  state.tasks = [task];
  state.occurrences = [o];
  assert.equal(planReminders(state, created, 60)[0].fireAt, created + 5000);
  assert.equal(planReminders(state, created, 60)[0].repeatMinutes, 30);
  assert.equal(ongoingStart(v, o.due), undefined);
  assert.equal(creationWindow(task, o.due), undefined);
  assert.equal(
    creationWindow({ ...task, state: "paused" }, created),
    undefined,
  );
  // Tomorrow retains its original midnight anchor instead of starting immediately.
  const tomorrow = generate(task, midnight + DAY, midnight + 2 * DAY)[0];
  state.occurrences = [tomorrow];
  assert.equal(tomorrow.activationAt, undefined);
  assert.equal(planReminders(state, created, 60)[0].fireAt, midnight + DAY);
  const beforeDue = {
    ...o,
    snapshot: {
      ...v,
      reminder: { ...v.reminder, at: "due" as const, lead: 10 },
    },
  };
  state.occurrences = [beforeDue];
  assert.equal(
    planReminders(state, created, 60)[0].fireAt,
    o.due - 10 * MINUTE,
  );
});
test("creation catch-up respects overnight windows, weekday/count limits and pauses", () => {
  const created = start;
  const v: TaskVersion = {
    ...version,
    effectiveFrom: created,
    duration: 12 * 60,
    schedule: {
      ...version.schedule,
      kind: "days",
      date: "2026-10-03",
      time: "22:00",
      interval: 1,
    },
  };
  assert.equal(
    ongoingStart(v, created),
    wallTime("2026-10-03", "22:00", v.schedule.zone).toMillis(),
  );
  assert.equal(
    ongoingStart(
      { ...v, schedule: { ...v.schedule, until: "2026-10-02" } },
      created,
    ),
    undefined,
  );
  assert.equal(
    ongoingStart(
      { ...v, schedule: { ...v.schedule, kind: "weeks", weekdays: [1] } },
      created,
    ),
    undefined,
  );
  const task = {
    id: "t",
    state: "active" as const,
    createdAt: created,
    versions: [v],
    periods: [
      { start: created, end: created + MINUTE },
      { start: created + 2 * MINUTE },
    ],
  };
  assert.equal(creationWindow(task, created + 2 * MINUTE), undefined);
});
test("start/due/expiry exact boundaries and pending protection", () => {
  const o = occurrence("t", version, start);
  const s = attempt();
  assert.equal(status(o, [], start - 1), "upcoming");
  assert.equal(status(o, [], start), "active");
  assert.equal(status(o, [], o.due), "late");
  assert.equal(status(o, [], o.expiry!), "expired");
  assert.equal(eligible(o, o.expiry!), false);
  assert.equal(status(o, [s], o.expiry! + 1), "pending");
  assert.equal(status(o, [s], s.protectionEndsAt), "expired");
});
test("verified timely submission completes after due/expiry; canceled cannot complete", () => {
  const o = occurrence("t", version, start);
  const s = attempt();
  s.result = normalize(
    JSON.stringify({
      schemaVersion: "1",
      decision: "verified",
      confidence: 0.96,
      reasonCode: "evidence_matches",
      reason: "A glass of water is visible.",
    }),
    "gemini",
    "test",
    o.expiry! + 100,
  );
  assert.equal(applyResult(o, s, o.expiry! + 100), true);
  assert.equal(o.completedAt, s.submittedAt);
  assert.equal(status(o, [s], start + DAY), "completed");
  const canceled = attempt();
  canceled.result = s.result;
  canceled.state = "canceled";
  const other = occurrence("t", version, start);
  assert.equal(applyResult(other, canceled, start + DAY), false);
  assert.equal(other.completedAt, undefined);
});
test("uncertain and malformed outputs never complete or count as rejection", () => {
  const result = normalize(
    JSON.stringify({
      schemaVersion: "1",
      decision: "verified",
      confidence: 0.4,
      reasonCode: "evidence_matches",
      reason: "Possibly water.",
    }),
    "gemini",
    "test",
    start,
  );
  assert.equal(result.decision, "uncertain");
  assert.throws(() => normalize("not json", "gemini", "test", start));
  const o = occurrence("t", version, start);
  const s = attempt();
  s.result = result;
  applyResult(o, s, start + 20 * MINUTE);
  assert.equal(o.completedAt, undefined);
  assert.equal(status(o, [s], start + 20 * MINUTE), "active");
  const failed = attempt();
  failed.state = "error";
  failed.error = "Network unavailable";
  assert.equal(status(o, [failed], start + 40 * MINUTE), "late");
});
test("retention deletes verified immediately, uncertain after 24h, keep never ages out", () => {
  const s = attempt();
  s.result = normalize(
    JSON.stringify({
      schemaVersion: "1",
      decision: "uncertain",
      confidence: 0.5,
      reasonCode: "ambiguous_activity",
      reason: "Not clear.",
    }),
    "gemini",
    "test",
    start,
  );
  assert.equal(imageDeadline(s), start + DAY);
  s.result.decision = "verified";
  assert.equal(imageDeadline(s), start);
  s.retention = "keep";
  assert.equal(imageDeadline(s), Infinity);
});
test("persistent repeats ignore legacy cap, due and expiry and stop on completion", () => {
  const state = freshState();
  const v = {
    ...version,
    reminder: { ...version.reminder, repeat: 5, max: 1 },
  };
  const o = occurrence("t", v, start);
  state.tasks = [
    {
      id: "t",
      state: "active",
      createdAt: start,
      versions: [v],
      periods: [{ start }],
    },
  ];
  state.occurrences = [o];
  assert.equal(planReminders(state, start - 1, 60).length, 1);
  const loop = planReminders(state, start + 30 * DAY, 60)[0];
  assert.equal(loop.repeatMinutes, 5);
  assert.equal(loop.fireAt, start);
  assert.equal(status(o, [], start + 30 * DAY), "late");
  assert.equal(eligible(o, start + 30 * DAY), true);
  state.submissions = [attempt()];
  assert.equal(planReminders(state, start, 60).length, 1);
  state.reminders = [
    {
      id: "snooze",
      occurrenceId: o.id,
      fireAt: start + 100 * DAY,
      ordinal: 1000,
      kind: "snooze",
    },
  ];
  assert.equal(planReminders(state, start, 60)[0].fireAt, start + 100 * DAY);
  assert.equal(planReminders(state, start, 60)[0].repeatMinutes, 5);
  o.completedAt = start + 30 * DAY;
  assert.equal(planReminders(state, start + 30 * DAY, 60).length, 0);
});
test("snooze schedules a one-off without an attempt budget", () => {
  const state = freshState();
  const v = { ...version, reminder: { ...version.reminder, repeat: 0 } };
  const o = occurrence("t", v, start);
  state.tasks = [
    {
      id: "t",
      state: "active",
      createdAt: start,
      versions: [v],
      periods: [{ start }],
    },
  ];
  state.occurrences = [o];
  state.reminders = [
    {
      id: `ph:${o.id}:1`,
      occurrenceId: o.id,
      fireAt: start + 20 * MINUTE,
      ordinal: 1,
      kind: "snooze",
    },
  ];
  assert.equal(planReminders(state, start + MINUTE, 60).length, 1);
  assert.equal(planReminders(state, start + MINUTE, 60)[0].kind, "snooze");
});
test("authenticated photo encryption fails if ciphertext is changed", () => {
  const key = new Uint8Array(32).fill(42),
    nonce = new Uint8Array(12).fill(9),
    plain = new TextEncoder().encode("photo bytes");
  const cipher = gcm(key, nonce).encrypt(plain);
  assert.deepEqual(gcm(key, nonce).decrypt(cipher), plain);
  cipher[0] ^= 1;
  assert.throws(() => gcm(key, nonce).decrypt(cipher));
});
