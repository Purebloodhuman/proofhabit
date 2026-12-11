import { requireNativeModule } from "expo-modules-core";
import { Platform } from "react-native";
import { AppState, Reminder } from "../domain/types";
import { alertContent, alarmFingerprint } from "../domain/alert-content";
export interface AlarmPermissions {
  exact: boolean;
  fullScreen: boolean;
  volume: number;
  batteryUnrestricted: boolean;
}
export interface AlarmStatus {
  rows: {
    id: string;
    occurrenceId: string;
    title: string;
    next: number;
    registered: boolean;
    ringing: boolean;
    pendingComplete: boolean;
    snoozed: boolean;
    interval: number;
    fingerprint: string;
  }[];
  lastFiredAt: number;
  lastRestoredAt: number;
}
export interface AlarmAction {
  token: string;
  occurrenceId: string;
  action: "snooze" | "complete" | "open";
  fireAt?: number;
  at: number;
}
interface NativeAlarm {
  permissions(): Promise<AlarmPermissions>;
  openPermission(kind: string): Promise<void>;
  reconcile(json: string): Promise<number>;
  test(): Promise<number>;
  testPair(): Promise<number>;
  cancelAll(): Promise<void>;
  actions(): Promise<string>;
  status(): Promise<string>;
  acknowledge(token: string): Promise<void>;
}
const native = () => requireNativeModule<NativeAlarm>("ProofHabitAlarm");
export async function alarmPermissions(): Promise<
  AlarmPermissions | undefined
> {
  return Platform.OS === "android" ? native().permissions() : undefined;
}
export async function openAlarmPermission(
  kind: "exact" | "screen" | "sound" | "battery",
): Promise<void> {
  if (Platform.OS === "android") await native().openPermission(kind);
}
export async function alarmStatus(): Promise<AlarmStatus> {
  return Platform.OS === "android"
    ? JSON.parse(await native().status())
    : { rows: [], lastFiredAt: 0, lastRestoredAt: 0 };
}
export async function testAlarm(): Promise<number> {
  if (Platform.OS !== "android")
    throw new Error("Ringing alarms are available in the Android app.");
  return native().test();
}
export async function testAlarmPair(): Promise<number> {
  if (Platform.OS !== "android")
    throw new Error("Alarm tests require Android.");
  return native().testPair();
}
export async function cancelAlarms(): Promise<void> {
  if (Platform.OS === "android") await native().cancelAll();
}
export async function reconcileAlarms(
  state: AppState,
  plan: Reminder[],
  preserveRinging = true,
): Promise<number> {
  if (Platform.OS !== "android") return 0;
  const clock = (time: string) =>
    time ? Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) : -1;
  const alarms = plan.flatMap((r) => {
    const o = state.occurrences.find((o) => o.id === r.occurrenceId);
    if (!o || o.snapshot.reminder.method !== "alarm") return [];
    const title = state.settings.hideAllContent
      ? "ProofHabit alarm"
      : o.snapshot.title;
    const detail = alertContent(o, state.settings, "android").body;
    const fingerprint = alarmFingerprint(o, state.settings, r);
    return [
      {
        id: r.id,
        occurrenceId: o.id,
        title,
        detail,
        hideLockScreen:
          state.settings.hideContent || Boolean(state.settings.hideAllContent),
        anchor: r.fireAt,
        interval: (r.repeatMinutes ?? 0) * 60000,
        snooze: o.snapshot.reminder.snooze,
        proof: o.snapshot.proof,
        catchUp:
          o.activationAt !== undefined && o.reminderEditedAt === undefined,
        quietStart: clock(state.settings.quietStart),
        quietEnd: clock(state.settings.quietEnd),
        zone: state.settings.zone,
        fingerprint,
      },
    ];
  });
  const alive = preserveRinging
    ? state.occurrences
        .filter(
          (o) =>
            o.completedAt === undefined &&
            o.snapshot.reminder.method === "alarm" &&
            state.tasks.some((t) => t.id === o.taskId),
        )
        .map((o) => o.id)
    : [];
  const aliveIds = new Set(alive);
  const presentation = Object.fromEntries(
    state.occurrences
      .filter((o) => o.start <= Date.now() && aliveIds.has(o.id))
      .map((o) => [
        o.id,
        {
          title: state.settings.hideAllContent
            ? "ProofHabit alarm"
            : o.snapshot.title,
          detail: alertContent(o, state.settings, "android").body,
          hideLockScreen:
            state.settings.hideContent ||
            Boolean(state.settings.hideAllContent),
        },
      ]),
  );
  return native().reconcile(
    JSON.stringify({ plans: alarms, alive, presentation }),
  );
}
export async function pendingAlarmActions(): Promise<AlarmAction[]> {
  if (Platform.OS !== "android") return [];
  return JSON.parse(await native().actions()) as AlarmAction[];
}
export async function acknowledgeAlarmAction(token: string): Promise<void> {
  if (Platform.OS === "android") await native().acknowledge(token);
}
