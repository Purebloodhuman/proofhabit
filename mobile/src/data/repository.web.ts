import { AppState, freshState } from "../domain/types";
const key = "proofhabit.preview.v1";
export async function load(): Promise<AppState> {
  if (typeof localStorage === "undefined") return freshState();
  const data = localStorage.getItem(key);
  if (!data) return freshState();
  const parsed = JSON.parse(data) as AppState;
  if (parsed.schema !== 1)
    throw new Error(
      "Unsupported preview data version. Data has not been reset.",
    );
  return { ...parsed, actionReceipts: parsed.actionReceipts ?? [] };
}
export async function save(state: AppState): Promise<void> {
  localStorage.setItem(key, JSON.stringify(state));
}
export const storageDescription =
  "Browser preview: data is stored in this browser without encryption. Native builds use encrypted phone storage.";
