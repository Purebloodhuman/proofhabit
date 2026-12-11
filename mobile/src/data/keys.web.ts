import { Provider } from "../domain/types";
const memory: Partial<Record<Provider, string>> = {};
export async function getKey(provider: Provider): Promise<string | null> {
  return memory[provider] || null;
}
export async function saveKey(
  provider: Provider,
  value: string,
): Promise<void> {
  memory[provider] = value.trim();
}
export async function clearKeys(): Promise<void> {
  delete memory.gemini;
  delete memory.openrouter;
}
export const keyStorageDescription =
  "Browser preview: keys stay in memory for this session. Use a native build for secure persistent credentials.";
