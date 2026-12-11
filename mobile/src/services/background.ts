import * as TaskManager from "expo-task-manager";
import * as BackgroundTask from "expo-background-task";
import { store } from "./store";
import { processAlarmActions } from "./alarm-actions";
const name = "proofhabit-maintenance";
TaskManager.defineTask(name, async () => {
  try {
    await store.init();
    await processAlarmActions();
    await store.processQueue();
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});
export async function registerBackground(): Promise<void> {
  try {
    if (await TaskManager.isAvailableAsync())
      await BackgroundTask.registerTaskAsync(name, { minimumInterval: 15 });
  } catch {
    store.setNotice(
      "Background refresh is unavailable. Open the app to upload queued photos and refresh reminders.",
    );
  }
}
