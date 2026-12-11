export type Provider = "gemini" | "openrouter";
export type Retention = "keep" | "delete";
export type TaskState = "active" | "paused" | "archived";
export interface Schedule {
  kind: "once" | "elapsed" | "days" | "weeks";
  date: string;
  time: string;
  zone: string;
  interval: number;
  weekdays: number[];
  until?: string;
  count?: number;
}
export interface ReminderPolicy {
  method: "none" | "notification" | "alarm";
  lead: number;
  at: "start" | "due";
  repeat: number;
  /** Legacy stored value; ignored. */
  max?: number;
  snooze: number;
  stop?: "due" | "expiry";
}
export interface TaskVersion {
  version: number;
  effectiveFrom: number;
  effectiveUntil?: number;
  title: string;
  description: string;
  evidence: string;
  proof: boolean;
  retention: Retention;
  schedule: Schedule;
  duration: number;
  expiry: "open" | "due" | "grace";
  grace: number;
  reminder: ReminderPolicy;
}
export interface Task {
  id: string;
  state: TaskState;
  createdAt: number;
  versions: TaskVersion[];
  periods: { start: number; end?: number }[];
}
export interface Occurrence {
  id: string;
  taskId: string;
  version: number;
  start: number;
  due: number;
  expiry?: number;
  /** Creation-time adoption of a window whose scheduled start already passed. */
  activationAt?: number;
  /** Latest live reminder edit; completion/proof/deadline snapshots stay intact. */
  reminderEditedAt?: number;
  snapshot: TaskVersion;
  intendedLocal: string;
  completedAt?: number;
  method?: "manual" | "ai";
  submissionId?: string;
}
export interface Result {
  decision: "verified" | "rejected" | "uncertain";
  modelDecision: "verified" | "rejected" | "uncertain";
  confidence: number;
  reasonCode: string;
  reason: string;
  provider: Provider;
  model: string;
  finishedAt: number;
  policyVersion: "1";
}
export type SubmissionState =
  "queued" | "processing" | "resolved" | "error" | "canceled" | "expired";
export interface Submission {
  id: string;
  occurrenceId: string;
  submittedAt: number;
  protectionEndsAt: number;
  provider: Provider;
  model: string;
  retention: Retention;
  imageId?: string;
  source: "camera" | "gallery";
  state: SubmissionState;
  attempts: number;
  nextAttemptAt: number;
  error?: string;
  retryable?: boolean;
  result?: Result;
}
export interface Reminder {
  id: string;
  occurrenceId: string;
  fireAt: number;
  repeatMinutes?: number;
  ordinal: number;
  kind: "initial" | "repeat" | "snooze";
}
export interface Settings {
  onboarded: boolean;
  provider: Provider;
  models: Record<Provider, string>;
  consents: Record<Provider, boolean>;
  retention: Retention;
  zone: string;
  hideContent: boolean;
  hideAllContent?: boolean;
  quietStart: string;
  quietEnd: string;
  defaultMethod: ReminderPolicy["method"];
  defaultLead: number;
  defaultRepeat: number;
  defaultMax?: number;
  defaultSnooze: number;
}
export interface AppState {
  schema: 1;
  tasks: Task[];
  occurrences: Occurrence[];
  submissions: Submission[];
  reminders: Reminder[];
  settings: Settings;
  actionReceipts: string[];
}
export type Status =
  | "upcoming"
  | "active"
  | "late"
  | "completed"
  | "expired"
  | "pending"
  | "rejected";
export const MINUTE = 60_000;
export const DAY = 86_400_000;
export const PENDING = new Set<SubmissionState>(["queued", "processing"]);
export function freshState(): AppState {
  return {
    schema: 1,
    tasks: [],
    occurrences: [],
    submissions: [],
    reminders: [],
    actionReceipts: [],
    settings: {
      onboarded: false,
      provider: "gemini",
      models: {
        gemini: "gemini-2.5-flash",
        openrouter: "google/gemini-2.5-flash",
      },
      consents: { gemini: false, openrouter: false },
      retention: "delete",
      zone:
        Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Singapore",
      hideContent: true,
      hideAllContent: false,
      quietStart: "",
      quietEnd: "",
      defaultMethod: "notification",
      defaultLead: 0,
      defaultRepeat: 30,
      defaultSnooze: 10,
    },
  };
}
