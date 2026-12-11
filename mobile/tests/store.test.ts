import { test } from "node:test";
import assert from "node:assert/strict";
import { DateTime } from "luxon";
import { Store, StorePorts } from "../src/services/core-store";
import { occurrence } from "../src/domain/recurrence";
import { normalize } from "../src/domain/verification";
import { ProviderError } from "../src/services/providers";
import { DAY, MINUTE, TaskVersion, freshState } from "../src/domain/types";
import { planReminders } from "../src/domain/reminders";
function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}
function fixture() {
  const now = Date.now(),
    start = now - 10 * MINUTE;
  const clock = DateTime.fromMillis(start, { zone: "Asia/Singapore" });
  const version: TaskVersion = {
    version: 1,
    effectiveFrom: start,
    title: "Water",
    description: "Drink water",
    evidence: "Visible glass",
    proof: true,
    retention: "delete",
    duration: 30,
    expiry: "grace",
    grace: 30,
    schedule: {
      kind: "once",
      date: clock.toISODate()!,
      time: clock.toFormat("HH:mm"),
      zone: "Asia/Singapore",
      interval: 1,
      weekdays: [],
    },
    reminder: {
      method: "none",
      at: "start",
      lead: 0,
      repeat: 0,
      max: 3,
      snooze: 10,
      stop: "due",
    },
  };
  const o = occurrence("task", version, start),
    state = freshState();
  state.settings.consents.gemini = true;
  state.tasks = [
    {
      id: "task",
      state: "active",
      createdAt: start,
      versions: [version],
      periods: [{ start }],
    },
  ];
  state.occurrences = [o];
  state.submissions = [
    {
      id: "proof",
      occurrenceId: o.id,
      submittedAt: now - 1000,
      protectionEndsAt: now - 1000 + 7 * DAY,
      provider: "gemini",
      model: "test-model",
      retention: "delete",
      imageId: "proof",
      source: "camera",
      state: "queued",
      attempts: 0,
      nextAttemptAt: now - 1000,
    },
  ];
  return state;
}
function harness(state = fixture()) {
  let persisted = structuredClone(state),
    counter = 0,
    calls = 0;
  let failSave = false;
  const images = new Map<string, string>([["proof", "AA=="]]);
  const ports: StorePorts = {
    repository: {
      load: async () => structuredClone(persisted),
      save: async (value) => {
        if (failSave) throw new Error("Disk full");
        persisted = structuredClone(value);
      },
    },
    vault: {
      putImage: async (id, b) => {
        images.set(id, b);
      },
      readImage: async (id) => {
        if (!images.has(id)) throw new Error("Missing");
        return images.get(id)!;
      },
      removeImage: async (id) => {
        images.delete(id);
      },
      cleanVault: async (ids) => {
        for (const key of images.keys())
          if (!ids.includes(key)) images.delete(key);
      },
      clearVault: async () => {
        images.clear();
      },
    },
    keys: { get: async () => "synthetic-test-key", clear: async () => {} },
    notifications: {
      permission: async () => true,
      reconcile: async (_s, p) => ({ enabled: true, scheduled: p.length }),
      cancel: async () => {},
      budget: 60,
    },
    verify: async (input) => {
      calls++;
      return normalize(
        JSON.stringify({
          schemaVersion: "1",
          decision: "verified",
          confidence: 0.99,
          reasonCode: "evidence_matches",
          reason: "Visible glass.",
        }),
        input.provider,
        input.model,
        Date.now(),
      );
    },
    id: () => `test-${++counter}`,
  };
  const store = new Store(ports);
  return {
    store,
    ports,
    images,
    persisted: () => persisted,
    calls: () => calls,
    fail: () => {
      failSave = true;
    },
  };
}
test("editing a live reminder replaces its interval, clears snooze and preserves proof/history", async () => {
  const state = fixture();
  const task = state.tasks[0];
  task.versions[0].schedule.kind = "days";
  task.versions[0].reminder.method = "notification";
  task.versions[0].reminder.repeat = 1;
  const o = state.occurrences[0];
  o.snapshot.reminder = { ...task.versions[0].reminder };
  const completed = structuredClone(o);
  completed.id = "completed-history";
  completed.completedAt = Date.now() - MINUTE;
  state.occurrences.push(completed);
  state.reminders.push({
    id: "snoozed",
    occurrenceId: o.id,
    fireAt: Date.now() + MINUTE,
    kind: "snooze",
    ordinal: 0,
  });
  const h = harness(state);
  let scheduledRepeat = 0;
  h.ports.notifications.reconcile = async (_s, plan) => {
    scheduledRepeat =
      plan.find((r) => r.occurrenceId === o.id)?.repeatMinutes ?? 0;
    return { enabled: true, scheduled: plan.length };
  };
  await h.store.init();
  const next = structuredClone(task.versions[0]);
  next.reminder.repeat = 30;
  next.duration = 90;
  next.proof = false;
  await h.store.saveTask(next, task.id);
  assert.equal(scheduledRepeat, 30, "save awaits native reminder replacement");
  const saved = h.persisted();
  const active = saved.occurrences.find((x) => x.id === o.id)!;
  assert.equal(active.snapshot.reminder.repeat, 30);
  assert.equal(active.due, o.due);
  assert.equal(active.snapshot.proof, true);
  assert.equal(saved.submissions[0].state, "queued");
  assert.deepEqual(
    saved.occurrences.find((x) => x.id === completed.id),
    completed,
  );
  assert.equal(
    saved.reminders.some((r) => r.occurrenceId === o.id),
    false,
  );
  const anchor = active.reminderEditedAt!;
  assert.ok(anchor >= task.createdAt);
  assert.equal(
    planReminders(saved, Date.now(), 200).find((r) => r.occurrenceId === o.id)
      ?.fireAt,
    anchor + 30 * MINUTE,
  );
  await h.store.reconcile();
  assert.equal(
    h.persisted().occurrences.find((x) => x.id === o.id)?.reminderEditedAt,
    anchor,
  );
  const restarted = harness(h.persisted());
  await restarted.store.init();
  assert.equal(
    restarted.persisted().occurrences.find((x) => x.id === o.id)
      ?.reminderEditedAt,
    anchor,
  );
  next.reminder.method = "none";
  await h.store.saveTask(next, task.id);
  assert.equal(scheduledRepeat, 0);
});
test("opening an older build's stale occurrence adopts its saved reminder edit once", async () => {
  const state = fixture();
  state.tasks[0].versions[0].schedule.kind = "days";
  const edited = structuredClone(state.tasks[0].versions[0]);
  edited.version = 2;
  edited.effectiveFrom = Date.now() - MINUTE;
  edited.reminder.method = "alarm";
  edited.reminder.repeat = 30;
  state.tasks[0].versions[0].effectiveUntil = edited.effectiveFrom;
  state.tasks[0].versions.push(edited);
  state.occurrences[0].snapshot.reminder.method = "notification";
  state.occurrences[0].snapshot.reminder.repeat = 1;
  const h = harness(state);
  await h.store.init();
  const repaired = h.persisted().occurrences[0];
  assert.equal(repaired.snapshot.reminder.repeat, 30);
  assert.equal(repaired.snapshot.reminder.method, "alarm");
  const anchor = repaired.reminderEditedAt;
  await h.store.reconcile();
  assert.equal(h.persisted().occurrences[0].reminderEditedAt, anchor);
});
test("native alarm snooze preserves its chosen time and completion is durable and idempotent", async () => {
  const state = fixture();
  state.submissions = [];
  const o = state.occurrences[0];
  o.snapshot.proof = false;
  o.snapshot.reminder.method = "alarm";
  o.snapshot.reminder.repeat = 30;
  const h = harness(state);
  await h.store.init();
  const at = Date.now(),
    fireAt = at + 10 * MINUTE;
  const snooze = {
    token: "native-snooze",
    occurrenceId: o.id,
    action: "snooze" as const,
    at,
    fireAt,
  };
  await h.store.applyAlarmAction(snooze);
  await h.store.applyAlarmAction(snooze);
  assert.equal(
    h.persisted().reminders.filter((r) => r.occurrenceId === o.id).length,
    1,
  );
  assert.equal(
    planReminders(h.persisted(), at, 200).find((r) => r.occurrenceId === o.id)
      ?.fireAt,
    fireAt,
  );
  const reopened = harness(h.persisted());
  await reopened.store.init();
  const complete = {
    token: "native-complete",
    occurrenceId: o.id,
    action: "complete" as const,
    at: at + 1000,
  };
  await reopened.store.applyAlarmAction(complete);
  await reopened.store.applyAlarmAction(complete);
  assert.equal(reopened.persisted().occurrences[0].completedAt, complete.at);
  assert.equal(reopened.persisted().occurrences[0].method, "manual");
  assert.equal(
    planReminders(reopened.persisted(), at + 2000, 200).some(
      (r) => r.occurrenceId === o.id,
    ),
    false,
  );
  assert.equal(
    reopened.persisted().actionReceipts.filter((t) => t === complete.token)
      .length,
    1,
  );
});
test("native alarm cannot complete a photo-proof habit", async () => {
  const h = harness();
  await h.store.init();
  const o = h.persisted().occurrences[0];
  await assert.rejects(
    h.store.applyAlarmAction({
      token: "forbidden-complete",
      occurrenceId: o.id,
      action: "complete",
      at: Date.now(),
    }),
    /photo proof/,
  );
  assert.equal(h.persisted().occurrences[0].completedAt, undefined);
  assert.equal(
    h.persisted().actionReceipts.includes("forbidden-complete"),
    false,
  );
  await h.store.applyAlarmAction({
    token: "open-proof",
    occurrenceId: o.id,
    action: "open",
    at: Date.now(),
  });
  assert.equal(h.persisted().occurrences[0].completedAt, undefined);
  assert.equal(h.persisted().submissions[0].state, "queued");
});
test("failed native alarm completion does not acknowledge or falsely publish completion", async () => {
  const state = fixture();
  state.occurrences[0].snapshot.proof = false;
  const h = harness(state);
  await h.store.init();
  h.fail();
  const o = h.persisted().occurrences[0];
  await assert.rejects(
    h.store.applyAlarmAction({
      token: "retry-completion",
      occurrenceId: o.id,
      action: "complete",
      at: Date.now(),
    }),
    /Disk full/,
  );
  assert.equal(h.persisted().occurrences[0].completedAt, undefined);
  assert.equal(h.store.getSnapshot().data.occurrences[0].completedAt, undefined);
  assert.equal(
    h.persisted().actionReceipts.includes("retry-completion"),
    false,
  );
});
test("initial open window is recovered on update and never duplicated or regenerated after completion", async () => {
  const state = fixture();
  const now = Date.now();
  state.occurrences = [];
  state.submissions = [];
  const task = state.tasks[0],
    v = task.versions[0];
  task.createdAt = now;
  task.periods = [{ start: now }];
  v.effectiveFrom = now;
  v.proof = false;
  v.reminder.method = "notification";
  v.reminder.repeat = 30;
  const h = harness(state);
  await h.store.init();
  const o = h.persisted().occurrences[0];
  assert.ok(o.start < now);
  assert.ok(o.due > now);
  assert.ok(o.activationAt !== undefined);
  await h.store.reconcile();
  assert.equal(h.persisted().occurrences.length, 1);
  const activation = o.activationAt;
  assert.equal(h.persisted().occurrences[0].activationAt, activation);
  await h.store.complete(o.id);
  await h.store.reconcile();
  assert.equal(h.persisted().occurrences.length, 1);
  assert.ok(h.persisted().occurrences[0].completedAt);
});
test("unlimited snoozes persist after expiry and completion cancels the repeating schedule", async () => {
  const state = fixture();
  state.submissions = [];
  const o = state.occurrences[0];
  o.snapshot.proof = false;
  o.snapshot.reminder = {
    method: "notification",
    at: "start",
    lead: 0,
    repeat: 1,
    max: 1,
    snooze: 10,
    stop: "due",
  };
  o.expiry = Date.now() - DAY;
  const h = harness(state);
  let scheduled = 0;
  h.ports.notifications.reconcile = async (_s, plan) => {
    scheduled = plan.length;
    return { enabled: true, scheduled };
  };
  await h.store.init();
  for (let n = 0; n < 20; n++)
    await h.store.snoozeFromNotification(o.id, `delivery-${n}`);
  assert.equal(h.persisted().reminders.length, 1);
  assert.equal(h.persisted().actionReceipts.length, 20);
  assert.equal(scheduled, 1);
  await h.store.complete(o.id);
  assert.equal(scheduled, 0);
  assert.ok(h.persisted().occurrences[0].completedAt);
});

test("queue resolves once, durably completes and removes delete-policy image", async () => {
  const h = harness();
  await h.store.init();
  await h.store.processQueue();
  await h.store.processQueue();
  assert.equal(h.calls(), 1);
  assert.equal(h.store.getSnapshot().data.submissions[0].state, "resolved");
  assert.equal(
    h.persisted().occurrences[0].completedAt,
    h.store.getSnapshot().data.occurrences[0].completedAt,
  );
  assert.ok(h.store.getSnapshot().data.occurrences[0].completedAt);
  assert.equal(h.images.has("proof"), false);
});
test("cancel during credential read cannot be resurrected by queue claim", async () => {
  const h = harness(),
    entered = deferred<void>(),
    key = deferred<string>();
  h.ports.keys.get = async () => {
    entered.resolve();
    return key.promise;
  };
  await h.store.init();
  const run = h.store.processQueue();
  await entered.promise;
  await h.store.cancelSubmission("proof");
  key.resolve("synthetic-test-key");
  await run;
  assert.equal(h.calls(), 0);
  assert.equal(h.store.getSnapshot().data.submissions[0].state, "canceled");
  assert.equal(
    h.store.getSnapshot().data.occurrences[0].completedAt,
    undefined,
  );
});
test("deleting task during inference discards provider result", async () => {
  const h = harness(),
    entered = deferred<void>(),
    finish = deferred<void>();
  const original = h.ports.verify;
  h.ports.verify = async (input) => {
    entered.resolve();
    await finish.promise;
    return original(input);
  };
  await h.store.init();
  const run = h.store.processQueue();
  await entered.promise;
  await h.store.deleteTask("task");
  finish.resolve();
  await run;
  assert.equal(h.store.getSnapshot().data.tasks.length, 0);
  assert.equal(h.store.getSnapshot().data.submissions.length, 0);
  assert.equal(h.images.size, 0);
});
test("consent revocation while provider finishes never completes", async () => {
  const h = harness(),
    entered = deferred<void>(),
    finish = deferred<void>();
  const original = h.ports.verify;
  h.ports.verify = async (input) => {
    entered.resolve();
    await finish.promise;
    return original(input);
  };
  await h.store.init();
  const run = h.store.processQueue();
  await entered.promise;
  await h.store.updateSettings({
    consents: { gemini: false, openrouter: false },
  });
  finish.resolve();
  await run;
  assert.equal(
    h.store.getSnapshot().data.occurrences[0].completedAt,
    undefined,
  );
  assert.notEqual(
    h.store.getSnapshot().data.submissions[0].result?.decision,
    "verified",
  );
});
test("network failure persists bounded retry and does not reject proof", async () => {
  const h = harness();
  h.ports.verify = async () => {
    throw new ProviderError("Network unavailable");
  };
  await h.store.init();
  await h.store.processQueue();
  const s = h.store.getSnapshot().data.submissions[0];
  assert.equal(s.state, "queued");
  assert.equal(s.attempts, 1);
  assert.ok(s.nextAttemptAt > Date.now());
  assert.equal(s.result, undefined);
  assert.ok(h.images.has("proof"));
  for (let i = 1; i < 5; i++) {
    await h.store.mutate((d) => {
      d.submissions[0].nextAttemptAt = 0;
    });
    await h.store.processQueue();
  }
  assert.equal(h.store.getSnapshot().data.submissions[0].state, "error");
  assert.equal(h.store.getSnapshot().data.submissions[0].attempts, 5);
  assert.equal(
    h.store.getSnapshot().data.occurrences[0].completedAt,
    undefined,
  );
});
test("disk write failure leaves published state unchanged", async () => {
  const h = harness();
  await h.store.init();
  h.fail();
  await assert.rejects(
    h.store.updateSettings({ retention: "keep" }),
    /Disk full/,
  );
  assert.equal(h.store.getSnapshot().data.settings.retention, "delete");
});
test("queued attempt keeps its chosen provider when Settings switches", async () => {
  const h = harness();
  await h.store.init();
  await h.store.updateSettings({ provider: "openrouter" });
  await h.store.processQueue();
  assert.equal(
    h.store.getSnapshot().data.submissions[0].result?.provider,
    "gemini",
  );
});
test("missing key pauses queue with no evidence decision", async () => {
  const h = harness();
  h.ports.keys.get = async () => null;
  await h.store.init();
  await h.store.processQueue();
  const s = h.store.getSnapshot().data.submissions[0];
  assert.equal(s.state, "error");
  assert.equal(s.result, undefined);
  assert.equal(h.calls(), 0);
  assert.ok(h.images.has("proof"));
});
