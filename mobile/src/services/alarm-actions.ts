import { pendingAlarmActions, acknowledgeAlarmAction } from "./alarms";
import { store } from "./store";
let processing = false;
export async function processAlarmActions(
  open?: (id: string) => void,
): Promise<void> {
  if (processing) return;
  processing = true;
  try {
    await store.init();
    for (const event of await pendingAlarmActions()) {
      if (event.action === "open" && !open) continue;
      await store.applyAlarmAction(event);
      if (event.action === "open" && store.occurrence(event.occurrenceId))
        open?.(event.occurrenceId);
      await acknowledgeAlarmAction(event.token);
    }
  } catch (error) {
    store.setNotice(
      error instanceof Error
        ? error.message
        : "Could not apply alarm action. Reopen the app to retry.",
    );
  } finally {
    processing = false;
  }
}
