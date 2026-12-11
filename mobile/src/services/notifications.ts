import { requireNativeModule } from "expo-modules-core";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { AppState, Reminder } from "../domain/types";
import { cancelAlarms, reconcileAlarms, testAlarm } from "./alarms";
import { alertContent, notificationFingerprint } from "../domain/alert-content";
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});
export const reminderBudget = Platform.OS === "ios" ? 60 : 200;
export async function scheduleTestNotification(
  method: "notification" | "alarm",
): Promise<number> {
  if (!(await notificationPermission(true)))
    throw new Error(
      "Notifications are denied. Enable ProofHabit notifications in your phone settings, then try again.",
    );
  if (method === "alarm") return testAlarm();
  // A separate namespace keeps normal reminder reconciliation from cancelling tests.
  const identifier = `ph-test:${method}`;
  await Notifications.cancelScheduledNotificationAsync(identifier);
  const fireAt = Date.now() + 5000;
  await Notifications.scheduleNotificationAsync({
    identifier,
    content: {
      title: "ProofHabit notification test",
      body: "Your test notification arrived. Habit reminders use these same notification settings.",
      sound: "default",
      data: { proofhabitTest: method },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: new Date(fireAt),
      channelId: "habits",
    },
  });
  return fireAt;
}
export function subscribeTestNotifications(
  callback: (method: "notification" | "alarm", deliveredAt: number) => void,
): () => void {
  const listener = Notifications.addNotificationReceivedListener(
    (notification) => {
      const method = notification.request.content.data?.proofhabitTest;
      if (
        notification.request.identifier.startsWith("ph-test:") &&
        (method === "notification" || method === "alarm")
      )
        callback(method, notification.date);
    },
  );
  return () => listener.remove();
}
export async function notificationPermission(
  request = false,
): Promise<boolean> {
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("habits", {
      name: "Habit reminders",
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  const current = await Notifications.getPermissionsAsync();
  if (
    current.granted ||
    current.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL
  )
    return true;
  if (!request || !current.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}
export async function reconcileNotifications(
  state: AppState,
  plan: Reminder[],
): Promise<{ enabled: boolean; scheduled: number; coverage?: number }> {
  const enabled = await notificationPermission();
  const pending = await Notifications.getAllScheduledNotificationsAsync();
  const byId = new Map(pending.map((n) => [n.identifier, n]));
  const notificationPlan = plan.filter(
    (r) =>
      state.occurrences.find((o) => o.id === r.occurrenceId)?.snapshot.reminder
        .method !== "alarm",
  );
  const desired = new Set(enabled ? notificationPlan.map((r) => r.id) : []);
  for (const request of pending)
    if (
      request.identifier.startsWith("ph:") &&
      !desired.has(request.identifier)
    )
      await Notifications.cancelScheduledNotificationAsync(request.identifier);
  if (!enabled) {
    await reconcileAlarms(state, [], false);
    return { enabled: false, scheduled: 0 };
  }
  await Notifications.setNotificationCategoryAsync("proofhabit", [
    {
      identifier: "open",
      buttonTitle: "Open task",
      options: { opensAppToForeground: true },
    },
    {
      identifier: "snooze",
      buttonTitle: "Snooze",
      options: { opensAppToForeground: true },
    },
  ]);
  await Notifications.setNotificationCategoryAsync("proofhabit-manual", [
    {
      identifier: "complete",
      buttonTitle: "Complete habit",
      options: { opensAppToForeground: true },
    },
    {
      identifier: "snooze",
      buttonTitle: "Snooze",
      options: { opensAppToForeground: true },
    },
    {
      identifier: "open",
      buttonTitle: "Open habit",
      options: { opensAppToForeground: true },
    },
  ]);
  let scheduled = 0;
  let coverage: number | undefined;
  for (const r of notificationPlan) {
    const o = state.occurrences.find((x) => x.id === r.occurrenceId);
    if (!o) continue;
    const old = byId.get(r.id);
    const message = alertContent(o, state.settings, Platform.OS);
    const fingerprint = notificationFingerprint(
      o,
      state.settings,
      r,
      Platform.OS,
    );
    if (old?.content.data?.fingerprint === fingerprint) {
      scheduled++;
      coverage = r.fireAt;
      continue;
    }
    if (old) await Notifications.cancelScheduledNotificationAsync(r.id);
    const content: Notifications.NotificationContentInput = {
      title: message.title,
      body: message.body,
      sound: "default",
      categoryIdentifier: message.categoryIdentifier,
      data: {
        occurrenceId: o.id,
        fireAt: r.fireAt,
        fingerprint,
        hideLockScreen: message.hideLockScreen,
      },
    };
    const channelId = "habits";
    if (r.repeatMinutes && Platform.OS === "android") {
      const clockMinutes = (time: string) =>
        time ? Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) : -1;
      const scheduler = requireNativeModule<{
        scheduleNotificationAsync(
          id: string,
          content: Notifications.NotificationContentInput,
          trigger: Record<string, unknown>,
        ): Promise<string>;
      }>("ExpoNotificationScheduler");
      await scheduler.scheduleNotificationAsync(r.id, content, {
        type: "proofhabitInterval",
        channelId,
        // Permission prompts may outlast a newly adopted window's first alert.
        // Keep existing timers stable; start an unscheduled adopted window promptly.
        anchor:
          !old && o.activationAt !== undefined && r.fireAt <= Date.now()
            ? Date.now() + 1000
            : r.fireAt,
        interval: r.repeatMinutes * 60000,
        quietStart: clockMinutes(state.settings.quietStart),
        quietEnd: clockMinutes(state.settings.quietEnd),
        zone: state.settings.zone,
      });
    } else {
      await Notifications.scheduleNotificationAsync({
        identifier: r.id,
        content,
        trigger:
          r.repeatMinutes && r.fireAt <= Date.now()
            ? {
                type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
                seconds: r.repeatMinutes * 60,
                repeats: true,
                channelId,
              }
            : {
                type: Notifications.SchedulableTriggerInputTypes.DATE,
                date: new Date(r.fireAt),
                channelId,
              },
      });
    }
    scheduled++;
    coverage = r.fireAt;
  }
  scheduled += await reconcileAlarms(state, plan);
  // Remove completed/deleted alerts and stale messages from edited reminders.
  const presented = await Notifications.getPresentedNotificationsAsync();
  for (const n of presented) {
    if (!n.request.identifier.startsWith("ph:")) continue;
    const o = state.occurrences.find(
      (o) => o.id === n.request.content.data?.occurrenceId,
    );
    const r = notificationPlan.find((r) => r.id === n.request.identifier);
    const message = o
      ? alertContent(o, state.settings, Platform.OS)
      : undefined;
    if (
      !o ||
      o.completedAt !== undefined ||
      o.snapshot.reminder.method !== "notification" ||
      (message &&
        (n.request.content.title !== message.title ||
          n.request.content.body !== message.body ||
          n.request.content.data?.hideLockScreen !== message.hideLockScreen)) ||
      (r &&
        n.request.content.data?.fingerprint !==
          notificationFingerprint(o, state.settings, r, Platform.OS))
    ) {
      await Notifications.dismissNotificationAsync(n.request.identifier);
    }
  }
  return { enabled: true, scheduled, coverage };
}
export async function cancelAllNotifications(): Promise<void> {
  await cancelAlarms();
  const all = await Notifications.getAllScheduledNotificationsAsync();
  for (const n of all)
    if (n.identifier.startsWith("ph:") || n.identifier.startsWith("ph-test:"))
      await Notifications.cancelScheduledNotificationAsync(n.identifier);
}
export function subscribeNotifications(
  callback: (id: string, action: string, receipt: string) => void,
): () => void {
  const dispatch = (r: Notifications.NotificationResponse) => {
    const id = r.notification.request.content.data?.occurrenceId;
    if (typeof id === "string")
      callback(
        id,
        r.actionIdentifier,
        `${r.notification.request.identifier}:${r.notification.date}:${r.actionIdentifier}`,
      );
  };
  const listener =
    Notifications.addNotificationResponseReceivedListener(dispatch);
  const initial = Notifications.getLastNotificationResponse();
  if (initial) dispatch(initial);
  return () => listener.remove();
}
