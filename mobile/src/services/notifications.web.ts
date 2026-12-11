import { AppState, Reminder } from "../domain/types";
export const reminderBudget = 60;
export async function scheduleTestNotification(
  _method: "notification" | "alarm",
): Promise<number> {
  throw new Error("Notification tests require the installed phone app.");
}
export function subscribeTestNotifications(
  _callback: (method: "notification" | "alarm", deliveredAt: number) => void,
): () => void {
  return () => {};
}
export async function notificationPermission(
  _request = false,
): Promise<boolean> {
  return false;
}
export async function reconcileNotifications(
  _state: AppState,
  _plan: Reminder[],
): Promise<{ enabled: boolean; scheduled: number; coverage?: number }> {
  return { enabled: false, scheduled: 0 };
}
export async function cancelAllNotifications(): Promise<void> {}
export function subscribeNotifications(
  _callback: (id: string, action: string, receipt: string) => void,
): () => void {
  return () => {};
}
