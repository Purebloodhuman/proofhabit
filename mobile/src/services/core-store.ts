import { DateTime } from "luxon";
import {
  AppState,
  DAY,
  MINUTE,
  Occurrence,
  PENDING,
  Provider,
  Settings,
  Submission,
  TaskVersion,
  freshState,
} from "../domain/types";
import { creationWindow, generate, wallTime } from "../domain/recurrence";
import {
  applyResult,
  eligible,
  imageDeadline,
  latest,
  status,
} from "../domain/lifecycle";
import { planReminders, syncReminderPolicies } from "../domain/reminders";
import { ProviderError, VerificationInput } from "./providers";
import type { Result, Reminder } from "../domain/types";

export function validateTask(v: TaskVersion): void {
  if (!v.title.trim() || v.title.length > 120)
    throw new Error("Enter a task title between 1 and 120 characters.");
  if (v.description.length > 2000)
    throw new Error("Description must be 2,000 characters or fewer.");
  if (v.proof && (!v.evidence.trim() || v.evidence.length > 1000))
    throw new Error(
      "Describe the expected visual evidence (1–1,000 characters).",
    );
  if (!Number.isInteger(v.duration) || v.duration < 1 || v.duration > 10080)
    throw new Error("Completion window must be 1–10,080 minutes.");
  const s = v.schedule;
  wallTime(s.date, s.time, s.zone);
  if (
    !Number.isInteger(s.interval) ||
    s.interval < 1 ||
    s.interval > (s.kind === "elapsed" ? 525600 : s.kind === "weeks" ? 52 : 365)
  )
    throw new Error("Choose a valid positive recurrence interval.");
  if (
    s.kind === "weeks" &&
    (!s.weekdays.length || s.weekdays.some((n) => n < 1 || n > 7))
  )
    throw new Error("Choose at least one weekday.");
  if (s.until && (!DateTime.fromISO(s.until).isValid || s.until < s.date))
    throw new Error(
      "The recurrence end date must be on or after the start date.",
    );
  if (
    s.count !== undefined &&
    (!Number.isInteger(s.count) || s.count < 1 || s.count > 10000)
  )
    throw new Error("Occurrence count must be 1–10,000.");
  if (
    v.expiry === "grace" &&
    (!Number.isInteger(v.grace) || v.grace < 1 || v.grace > 10080)
  )
    throw new Error("Grace period must be 1–10,080 minutes.");
  const p = v.reminder;
  if (!Number.isInteger(p.lead) || p.lead < 0 || p.lead > 1440)
    throw new Error("Reminder lead must be 0–1,440 minutes.");
  if (
    !Number.isInteger(p.repeat) ||
    (p.repeat !== 0 && (p.repeat < 1 || p.repeat > 1440))
  )
    throw new Error(
      "Repeat reminders every 1–1,440 minutes, or 0 for no repeats.",
    );
  if (!Number.isInteger(p.snooze) || p.snooze < 1 || p.snooze > 120)
    throw new Error("Snooze must be 1–120 minutes.");
}
interface Snapshot {
  data: AppState;
  now: number;
  ready: boolean;
  error?: string;
  notice?: string;
  notifications: boolean;
  scheduled: number;
  coverage?: number;
}

export interface StorePorts {
  repository: {
    load: () => Promise<AppState>;
    save: (state: AppState) => Promise<void>;
  };
  vault: {
    putImage: (id: string, base64: string) => Promise<void>;
    readImage: (id: string) => Promise<string>;
    removeImage: (id: string) => Promise<void>;
    cleanVault: (ids: string[]) => Promise<void>;
    clearVault: () => Promise<void>;
  };
  keys: {
    get: (provider: Provider) => Promise<string | null>;
    clear: () => Promise<void>;
  };
  notifications: {
    permission: (request?: boolean) => Promise<boolean>;
    reconcile: (
      state: AppState,
      plan: Reminder[],
    ) => Promise<{ enabled: boolean; scheduled: number; coverage?: number }>;
    cancel: () => Promise<void>;
    budget: number;
  };
  verify: (input: VerificationInput) => Promise<Result>;
  id: () => string;
}

export class Store {
  constructor(private readonly ports: StorePorts) {}
  private snapshot: Snapshot = {
    data: freshState(),
    now: Date.now(),
    ready: false,
    notifications: false,
    scheduled: 0,
  };
  private listeners = new Set<() => void>();
  private tail: Promise<unknown> = Promise.resolve();
  private boot?: Promise<void>;
  private processing = false;
  private controller?: AbortController;
  private inflight?: string;
  private scheduleTail: Promise<unknown> = Promise.resolve();
  getSnapshot = () => this.snapshot;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private publish(update: Partial<Snapshot>) {
    this.snapshot = { ...this.snapshot, ...update, now: Date.now() };
    for (const l of this.listeners) l();
  }
  setNotice(notice?: string) {
    this.publish({ notice });
  }
  init(): Promise<void> {
    if (!this.boot)
      this.boot = (async () => {
        try {
          const state = await this.ports.repository.load();
          for (const s of state.submissions)
            if (s.state === "processing") {
              s.state = "queued";
              s.nextAttemptAt = Date.now();
            }
          await this.ports.repository.save(state);
          this.publish({ data: state, ready: true });
          await this.ports.vault.cleanVault(
            state.submissions.flatMap((s) => (s.imageId ? [s.imageId] : [])),
          );
          await this.reconcile();
        } catch (e) {
          this.publish({
            error:
              e instanceof Error
                ? e.message
                : "Local storage could not be opened.",
          });
        }
      })();
    return this.boot;
  }
  mutate(fn: (draft: AppState) => void): Promise<void> {
    const operation = this.tail.then(async () => {
      const draft = JSON.parse(JSON.stringify(this.snapshot.data)) as AppState;
      fn(draft);
      await this.ports.repository.save(draft);
      this.publish({ data: draft });
    });
    this.tail = operation.catch(() => {});
    return operation;
  }
  async reconcile(): Promise<void> {
    if (!this.snapshot.ready) return;
    const now = Date.now();
    const deleteIds: string[] = [];
    await this.mutate((d) => {
      const existing = new Set(d.occurrences.map((o) => o.id));
      const day = DateTime.fromMillis(now).startOf("day").toMillis();
      let future = d.occurrences.filter((o) => o.start > now).length;
      for (const t of d.tasks.filter((t) => t.state === "active")) {
        const hasInitialWindow = d.occurrences.some(
          (o) =>
            o.taskId === t.id &&
            o.version === t.versions[0]?.version &&
            o.start <= t.createdAt &&
            t.createdAt < o.due,
        );
        const initial = hasInitialWindow ? undefined : creationWindow(t, now);
        const candidates = [
          ...(initial ? [initial] : []),
          ...generate(t, day, now, 1000),
          ...generate(t, now, now + 30 * DAY, 1000),
        ];
        for (const o of candidates)
          if (!existing.has(o.id) && (o.start <= now || future < 10000)) {
            d.occurrences.push(o);
            existing.add(o.id);
            if (o.start > now) future++;
          }
      }
      syncReminderPolicies(d, now);
      for (const s of d.submissions) {
        if (PENDING.has(s.state) && now >= s.protectionEndsAt) {
          s.state = "expired";
          s.error =
            "The seven-day verification window ended. Submit a new photo if this occurrence is still open.";
        }
        if (s.imageId && now >= imageDeadline(s)) {
          deleteIds.push(s.imageId);
          delete s.imageId;
        }
      }
      d.reminders = d.reminders.filter((r) => r.fireAt > now - 7 * DAY);
    });
    for (const id of deleteIds) await this.ports.vault.removeImage(id);
    void this.refreshReminders();
  }
  async ensureDay(date: string): Promise<void> {
    const start = DateTime.fromISO(date).startOf("day");
    if (!start.isValid) return;
    await this.mutate((d) => {
      const known = new Set(d.occurrences.map((o) => o.id));
      for (const task of d.tasks)
        for (const o of generate(
          task,
          start.toMillis(),
          start.plus({ days: 1 }).toMillis(),
          2000,
        ))
          if (!known.has(o.id)) {
            d.occurrences.push(o);
            known.add(o.id);
          }
    });
  }
  async saveTask(v: TaskVersion, id?: string): Promise<string> {
    validateTask(v);
    const now = Date.now();
    const taskId = id ?? this.ports.id();
    await this.mutate((d) => {
      const existing = d.tasks.find((t) => t.id === taskId);
      if (existing) {
        const current = existing.versions.at(-1)!;
        current.effectiveUntil = now + 1;
        existing.versions.push({
          ...v,
          version: current.version + 1,
          effectiveFrom: now + 1,
        });
        d.occurrences = d.occurrences.filter(
          (o) => o.taskId !== taskId || o.start <= now,
        );
      } else
        d.tasks.push({
          id: taskId,
          state: "active",
          createdAt: now,
          versions: [{ ...v, version: 1, effectiveFrom: now }],
          periods: [{ start: now }],
        });
    });
    await this.reconcile();
    await this.refreshReminders();
    return taskId;
  }
  async taskState(
    id: string,
    state: "active" | "paused" | "archived",
  ): Promise<void> {
    const now = Date.now();
    await this.mutate((d) => {
      const t = d.tasks.find((t) => t.id === id);
      if (!t) return;
      if (t.state === state) return;
      if (state === "active") t.periods.push({ start: now });
      else {
        const p = t.periods.at(-1);
        if (p && !p.end) p.end = now;
      }
      t.state = state;
      if (state !== "active")
        d.occurrences = d.occurrences.filter(
          (o) => o.taskId !== id || o.start <= now,
        );
    });
    await this.reconcile();
  }
  async deleteTask(id: string): Promise<void> {
    const state = this.snapshot.data;
    const occurrenceIds = new Set(
      state.occurrences.filter((o) => o.taskId === id).map((o) => o.id),
    );
    const subs = state.submissions.filter((s) =>
      occurrenceIds.has(s.occurrenceId),
    );
    if (subs.some((s) => s.id === this.inflight)) this.controller?.abort();
    await this.mutate((d) => {
      d.tasks = d.tasks.filter((t) => t.id !== id);
      d.occurrences = d.occurrences.filter((o) => o.taskId !== id);
      d.submissions = d.submissions.filter(
        (s) => !occurrenceIds.has(s.occurrenceId),
      );
      d.reminders = d.reminders.filter(
        (r) => !occurrenceIds.has(r.occurrenceId),
      );
    });
    for (const s of subs)
      if (s.imageId) await this.ports.vault.removeImage(s.imageId);
    await this.refreshReminders();
  }
  async complete(id: string): Promise<void> {
    await this.mutate((d) => {
      const o = d.occurrences.find((o) => o.id === id);
      if (!o || o.snapshot.proof || !eligible(o, Date.now()))
        throw new Error("This occurrence cannot be manually completed.");
      o.completedAt = Date.now();
      o.method = "manual";
    });
    await this.refreshReminders();
  }
  async submit(
    id: string,
    base64: string,
    source: "camera" | "gallery",
  ): Promise<string> {
    if (
      !base64 ||
      base64.length > 6990508 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)
    )
      throw new Error("Choose a valid photo smaller than 5 MiB.");
    const now = Date.now();
    const data = this.snapshot.data;
    const provider = data.settings.provider;
    if (!data.settings.consents[provider])
      throw new Error(
        "Enable photo-processing consent for this provider in Settings first.",
      );
    const submissionId = this.ports.id();
    await this.ports.vault.putImage(submissionId, base64);
    try {
      await this.mutate((d) => {
        const o = d.occurrences.find((o) => o.id === id);
        if (!o || !o.snapshot.proof || !eligible(o, now))
          throw new Error("This occurrence is not open for proof.");
        if (
          d.submissions.some(
            (s) => s.occurrenceId === id && PENDING.has(s.state),
          )
        )
          throw new Error("This occurrence already has a pending photo.");
        const daily = d.submissions.filter((s) => now - s.submittedAt < DAY);
        if (
          daily.length >= 20 ||
          daily.filter((s) => s.occurrenceId === id).length >= 5
        )
          throw new Error("Daily photo limit reached. Try again tomorrow.");
        d.submissions.push({
          id: submissionId,
          occurrenceId: id,
          submittedAt: now,
          protectionEndsAt: now + 7 * DAY,
          provider,
          model: d.settings.models[provider].trim(),
          retention: o.snapshot.retention,
          imageId: submissionId,
          source,
          state: "queued",
          attempts: 0,
          nextAttemptAt: now,
        });
      });
    } catch (e) {
      await this.ports.vault.removeImage(submissionId);
      throw e;
    }
    await this.refreshReminders();
    void this.processQueue();
    return submissionId;
  }
  async cancelSubmission(id: string): Promise<void> {
    if (this.inflight === id) this.controller?.abort();
    const old = this.snapshot.data.submissions.find((s) => s.id === id);
    const image = old?.imageId;
    await this.mutate((d) => {
      const s = d.submissions.find((s) => s.id === id);
      if (!s) return;
      if (s.state !== "resolved") s.state = "canceled";
      delete s.imageId;
    });
    if (image) await this.ports.vault.removeImage(image);
    await this.refreshReminders();
  }
  async retry(id: string): Promise<void> {
    await this.mutate((d) => {
      const s = d.submissions.find((s) => s.id === id);
      if (
        !s?.imageId ||
        Date.now() >= s.protectionEndsAt ||
        s.state === "canceled" ||
        s.state === "resolved"
      )
        throw new Error(
          "This photo is no longer available for retry. Submit a new photo if the task is still open.",
        );
      s.state = "queued";
      s.attempts = 0;
      s.nextAttemptAt = Date.now();
      delete s.error;
    });
    void this.processQueue();
  }
  async updateSettings(update: Partial<Settings>): Promise<void> {
    if (update.zone && !DateTime.now().setZone(update.zone).isValid)
      throw new Error(
        "Enter a valid IANA time zone, for example Asia/Singapore.",
      );
    if (
      update.quietStart &&
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(update.quietStart)
    )
      throw new Error("Quiet hours must use HH:mm.");
    if (update.quietEnd && !/^([01]\d|2[0-3]):[0-5]\d$/.test(update.quietEnd))
      throw new Error("Quiet hours must use HH:mm.");
    if (update.consents && this.inflight) {
      const s = this.snapshot.data.submissions.find(
        (x) => x.id === this.inflight,
      );
      if (s && !update.consents[s.provider]) this.controller?.abort();
    }
    await this.mutate((d) => {
      d.settings = { ...d.settings, ...update };
    });
    await this.refreshReminders();
  }
  async refreshReminders(): Promise<void> {
    const run = this.scheduleTail.then(async () => {
      if (!this.snapshot.ready) return;
      const state = this.snapshot.data;
      const plan = planReminders(
        state,
        Date.now(),
        this.ports.notifications.budget,
      );
      try {
        const report = await this.ports.notifications.reconcile(state, plan);
        this.publish({
          notifications: report.enabled,
          scheduled: report.scheduled,
          coverage: report.coverage,
        });
      } catch (error) {
        this.publish({
          notice:
            error instanceof Error
              ? error.message
              : "Some reminders could not be scheduled. Reopen the app and check notification settings.",
        });
      }
    });
    this.scheduleTail = run.catch(() => {});
    await run;
  }
  async enableNotifications(): Promise<boolean> {
    const granted = await this.ports.notifications.permission(true);
    await this.refreshReminders();
    return granted;
  }
  async snooze(id: string): Promise<void> {
    await this.mutate((d) => {
      const o = d.occurrences.find((o) => o.id === id);
      if (
        !o ||
        ["completed", "expired"].includes(status(o, d.submissions, Date.now()))
      )
        throw new Error("This occurrence does not need a snoozed reminder.");
      const p = o.snapshot.reminder;
      const fireAt = Date.now() + p.snooze * MINUTE;
      const reminder = {
        id: `ph:${id}:snooze`,
        occurrenceId: id,
        fireAt,
        ordinal: 0,
        kind: "snooze" as const,
      };
      d.reminders = d.reminders.filter((r) => r.occurrenceId !== id);
      d.reminders.push(reminder);
    });
    await this.refreshReminders();
  }
  async snoozeFromNotification(id: string, receipt: string): Promise<void> {
    let seen = false;
    await this.mutate((d) => {
      seen = d.actionReceipts.includes(receipt);
      if (!seen) d.actionReceipts = [...d.actionReceipts, receipt].slice(-1000);
    });
    if (!seen) await this.snooze(id);
  }
  async applyAlarmAction(event: {
    token: string;
    occurrenceId: string;
    action: "snooze" | "complete" | "open";
    fireAt?: number;
    at: number;
  }): Promise<void> {
    await this.mutate((d) => {
      if (d.actionReceipts.includes(event.token)) return;
      const o = d.occurrences.find((o) => o.id === event.occurrenceId);
      if (o && o.completedAt === undefined && event.action === "complete") {
        if (
          o.snapshot.proof ||
          !Number.isFinite(event.at) ||
          !eligible(o, event.at)
        )
          throw new Error(
            "This habit needs photo proof or is no longer open. Open its occurrence in ProofHabit.",
          );
        o.completedAt = event.at;
        o.method = "manual";
      } else if (
        o &&
        o.completedAt === undefined &&
        event.action === "snooze"
      ) {
        if (
          !Number.isFinite(event.fireAt) ||
          !Number.isFinite(event.at) ||
          event.fireAt! <= event.at
        )
          throw new Error("Invalid alarm snooze time.");
        d.reminders = d.reminders.filter((r) => r.occurrenceId !== o.id);
        d.reminders.push({
          id: `ph:${o.id}:snooze`,
          occurrenceId: o.id,
          fireAt: event.fireAt!,
          kind: "snooze",
          ordinal: 0,
        });
      }
      d.actionReceipts = [...d.actionReceipts, event.token].slice(-1000);
    });
    await this.refreshReminders();
  }
  async processQueue(): Promise<void> {
    if (this.processing || !this.snapshot.ready) return;
    this.processing = true;
    try {
      await this.reconcile();
      while (true) {
        const data = this.snapshot.data;
        const s = data.submissions.find(
          (s) =>
            s.state === "queued" &&
            s.nextAttemptAt <= Date.now() &&
            Date.now() < s.protectionEndsAt,
        );
        if (!s) break;
        const key = await this.ports.keys.get(s.provider);
        if (!key || !data.settings.consents[s.provider]) {
          await this.mutate((d) => {
            const a = d.submissions.find((x) => x.id === s.id);
            if (a?.state === "queued") {
              a.state = "error";
              a.retryable = false;
              a.error = !key
                ? "Add your API key in Settings, then retry this photo."
                : "Photo-processing consent is disabled for this provider.";
            }
          });
          continue;
        }
        const o = data.occurrences.find((o) => o.id === s.occurrenceId);
        if (!o || !s.imageId) {
          await this.cancelSubmission(s.id);
          continue;
        }
        this.controller = new AbortController();
        this.inflight = s.id;
        const timer = setTimeout(() => this.controller?.abort(), 30_000);
        let claimed = false;
        await this.mutate((d) => {
          const a = d.submissions.find((x) => x.id === s.id);
          if (
            a?.state === "queued" &&
            a.imageId &&
            d.settings.consents[a.provider]
          ) {
            claimed = true;
            a.state = "processing";
            a.attempts++;
            delete a.error;
          }
        });
        if (!claimed) {
          clearTimeout(timer);
          this.controller = undefined;
          this.inflight = undefined;
          continue;
        }
        try {
          const image = await this.ports.vault.readImage(s.imageId);
          const result = await this.ports.verify({
            provider: s.provider,
            model: s.model,
            key,
            image,
            task: o.snapshot,
            signal: this.controller.signal,
          });
          if (this.controller.signal.aborted)
            throw new ProviderError(
              "Verification was interrupted. No result was applied.",
            );
          await this.mutate((d) => {
            const a = d.submissions.find((x) => x.id === s.id);
            const target = d.occurrences.find((x) => x.id === s.occurrenceId);
            if (!a || !target || !PENDING.has(a.state)) return;
            if (!d.settings.consents[a.provider]) {
              a.state = "error";
              a.retryable = false;
              a.error =
                "Photo-processing consent was revoked. No result was applied.";
              return;
            }
            a.result = result;
            if (!applyResult(target, a, Date.now())) {
              a.state = "expired";
              delete a.result;
            }
          });
        } catch (e) {
          await this.mutate((d) => {
            const a = d.submissions.find((x) => x.id === s.id);
            if (!a || !PENDING.has(a.state)) return;
            const error =
              e instanceof ProviderError
                ? e
                : new ProviderError(
                    "The local photo could not be read. Try resubmitting.",
                    false,
                  );
            a.error = error.message;
            a.retryable = error.retryable;
            const delays = [30_000, 120_000, 600_000, 3_600_000];
            if (error.retryable && a.attempts < 5) {
              a.state = "queued";
              a.nextAttemptAt =
                Date.now() +
                Math.max(delays[a.attempts - 1], error.retryAfter) +
                Math.floor(Math.random() * 5000);
            } else a.state = "error";
          });
        } finally {
          clearTimeout(timer);
          this.controller = undefined;
          this.inflight = undefined;
        }
        await this.reconcile();
      }
    } catch (e) {
      this.setNotice(
        e instanceof Error
          ? e.message
          : "Queue processing paused. Reopen the app to retry.",
      );
    } finally {
      this.processing = false;
    }
  }
  async clearData(): Promise<void> {
    this.controller?.abort();
    await this.mutate((d) => Object.assign(d, freshState()));
    await this.ports.notifications.cancel();
    await this.ports.vault.clearVault();
    await this.ports.keys.clear();
    this.publish({ scheduled: 0, coverage: undefined, notice: undefined });
  }
  async deleteAllPhotos(): Promise<void> {
    this.controller?.abort();
    await this.mutate((d) => {
      for (const s of d.submissions) {
        if (PENDING.has(s.state) || s.state === "error") s.state = "canceled";
        delete s.imageId;
      }
    });
    await this.ports.vault.clearVault();
    await this.refreshReminders();
  }
  abortProvider(provider: Provider) {
    const s = this.snapshot.data.submissions.find(
      (x) => x.id === this.inflight,
    );
    if (s?.provider === provider) this.controller?.abort();
  }
  occurrence(id: string): Occurrence | undefined {
    return this.snapshot.data.occurrences.find((o) => o.id === id);
  }
  latest(id: string): Submission | undefined {
    const o = this.occurrence(id);
    return o ? latest(o, this.snapshot.data.submissions) : undefined;
  }
}
