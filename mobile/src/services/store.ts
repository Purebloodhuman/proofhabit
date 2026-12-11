import * as Crypto from "expo-crypto";
import * as repository from "../data/repository";
import * as vault from "../data/vault";
import { getKey, clearKeys } from "../data/keys";
import {
  notificationPermission,
  reconcileNotifications,
  cancelAllNotifications,
  reminderBudget,
} from "./notifications";
import { verify } from "./providers";
import { Store } from "./core-store";
export { validateTask } from "./core-store";
export const store = new Store({
  repository,
  vault,
  keys: { get: getKey, clear: clearKeys },
  notifications: {
    permission: notificationPermission,
    reconcile: reconcileNotifications,
    cancel: cancelAllNotifications,
    budget: reminderBudget,
  },
  verify,
  id: () => Crypto.randomUUID(),
});
