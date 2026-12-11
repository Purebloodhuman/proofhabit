import type { AlarmAction, AlarmPermissions, AlarmStatus } from "./alarms";
import type { AppState, Reminder } from "../domain/types";
export type { AlarmAction, AlarmPermissions, AlarmStatus } from "./alarms";
export async function alarmPermissions(): Promise<
  AlarmPermissions | undefined
> {
  return undefined;
}
export async function openAlarmPermission(
  _kind: "exact" | "screen" | "sound" | "battery",
): Promise<void> {}
export async function alarmStatus(): Promise<AlarmStatus> {
  return { rows: [], lastFiredAt: 0, lastRestoredAt: 0 };
}
export async function testAlarm(): Promise<number> {
  throw new Error("Ringing alarms require the Android app.");
}
export async function testAlarmPair(): Promise<number> {
  throw new Error("Alarm tests require Android.");
}
export async function cancelAlarms(): Promise<void> {}
export async function reconcileAlarms(
  _state: AppState,
  _plan: Reminder[],
  _preserveRinging = true,
): Promise<number> {
  return 0;
}
export async function pendingAlarmActions(): Promise<AlarmAction[]> {
  return [];
}
export async function acknowledgeAlarmAction(_token: string): Promise<void> {}
