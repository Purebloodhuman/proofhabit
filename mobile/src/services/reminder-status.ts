import * as Notifications from "expo-notifications";
import { requireNativeModule } from "expo-modules-core";
import { Platform } from "react-native";
import { alarmPermissions, alarmStatus } from "./alarms";
export async function readReminderStatus() {
  const [access, alarms, permission, requests] = await Promise.all([
    alarmPermissions(),
    alarmStatus(),
    Notifications.getPermissionsAsync(),
    Notifications.getAllScheduledNotificationsAsync(),
  ]);
  const scheduler =
    Platform.OS === "android"
      ? requireNativeModule<{
          getNextTriggerDateAsync(trigger: object): Promise<number | null>;
        }>("ExpoNotificationScheduler")
      : undefined;
  const notifications = await Promise.all(
    requests
      .filter(
        (r) =>
          r.identifier.startsWith("ph:") || r.identifier.startsWith("ph-test:"),
      )
      .map(async (r) => {
        const trigger = r.trigger as unknown as Record<string, unknown> | null;
        let next: number | null = null;
        let error = "";
        try {
          if (trigger?.type === "date")
            next = Number(trigger.value ?? trigger.timestamp);
          else if (scheduler && trigger && trigger.type !== "timeInterval")
            next = await scheduler.getNextTriggerDateAsync(trigger);
          else if (trigger) error = "Next time unavailable on this platform";
        } catch {
          error = "Unable to read next time";
        }
        return {
          id: r.identifier,
          title: r.content.title || "ProofHabit reminder",
          fingerprint: String(r.content.data?.fingerprint ?? ""),
          next: Number.isFinite(next) ? next : null,
          error,
        };
      }),
  );
  const channel =
    Platform.OS === "android"
      ? await Notifications.getNotificationChannelAsync("habits")
      : null;
  return {
    access,
    alarms,
    enabled:
      permission.granted ||
      permission.ios?.status ===
        Notifications.IosAuthorizationStatus.PROVISIONAL,
    notifications,
    channelBlocked:
      channel?.importance === Notifications.AndroidImportance.NONE,
    checkedAt: Date.now(),
  };
}
export type ReminderStatus = Awaited<ReturnType<typeof readReminderStatus>>;
