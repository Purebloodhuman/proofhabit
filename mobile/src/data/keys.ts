import * as SecureStore from "expo-secure-store";
import * as Crypto from "expo-crypto";
import { Provider } from "../domain/types";
const options = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};
export async function getKey(provider: Provider): Promise<string | null> {
  return SecureStore.getItemAsync(`proofhabit.${provider}`, options);
}
export async function saveKey(
  provider: Provider,
  value: string,
): Promise<void> {
  if (value.trim())
    await SecureStore.setItemAsync(
      `proofhabit.${provider}`,
      value.trim(),
      options,
    );
  else await SecureStore.deleteItemAsync(`proofhabit.${provider}`, options);
}
export async function installationKey(): Promise<Uint8Array> {
  let hex = await SecureStore.getItemAsync("proofhabit.installation", options);
  if (!hex) {
    const bytes = await Crypto.getRandomBytesAsync(32);
    hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    await SecureStore.setItemAsync("proofhabit.installation", hex, options);
  }
  if (!/^[a-f0-9]{64}$/.test(hex))
    throw new Error(
      "The local encryption key is unavailable. Your data has not been reset.",
    );
  return Uint8Array.from(hex.match(/../g)!, (x) => parseInt(x, 16));
}
export async function clearKeys(): Promise<void> {
  await saveKey("gemini", "");
  await saveKey("openrouter", "");
}
export const keyStorageDescription =
  "Keys are stored in your phone’s secure credential storage.";
