import * as FS from "expo-file-system/legacy";
import * as Crypto from "expo-crypto";
import { gcm } from "@noble/ciphers/aes";
import { fromByteArray, toByteArray } from "base64-js";
import { installationKey } from "./keys";
const root = `${FS.documentDirectory}proof-vault/`;
const previewRoot = `${FS.cacheDirectory}proof-previews/`;
async function ensure() {
  await FS.makeDirectoryAsync(root, { intermediates: true });
}
export async function putImage(id: string, base64: string): Promise<void> {
  await ensure();
  const key = await installationKey();
  const nonce = await Crypto.getRandomBytesAsync(12);
  const ciphertext = gcm(key, nonce).encrypt(toByteArray(base64));
  const combined = new Uint8Array(nonce.length + ciphertext.length);
  combined.set(nonce);
  combined.set(ciphertext, 12);
  await FS.writeAsStringAsync(`${root}${id}.bin`, fromByteArray(combined), {
    encoding: FS.EncodingType.Base64,
  });
}
export async function readImage(id: string): Promise<string> {
  const bytes = toByteArray(
    await FS.readAsStringAsync(`${root}${id}.bin`, {
      encoding: FS.EncodingType.Base64,
    }),
  );
  return fromByteArray(
    gcm(await installationKey(), bytes.slice(0, 12)).decrypt(bytes.slice(12)),
  );
}
export async function removeImage(id: string): Promise<void> {
  await FS.deleteAsync(`${root}${id}.bin`, { idempotent: true });
}
export async function previewImage(id: string): Promise<string> {
  await FS.makeDirectoryAsync(previewRoot, { intermediates: true });
  const uri = `${previewRoot}${id}.jpg`;
  await FS.writeAsStringAsync(uri, await readImage(id), {
    encoding: FS.EncodingType.Base64,
  });
  return uri;
}
export async function removePreview(uri: string): Promise<void> {
  if (uri.startsWith(previewRoot))
    await FS.deleteAsync(uri, { idempotent: true });
}
export async function cleanVault(activeIds: string[]): Promise<void> {
  await ensure();
  const keep = new Set(activeIds.map((id) => `${id}.bin`));
  for (const file of await FS.readDirectoryAsync(root))
    if (!keep.has(file))
      await FS.deleteAsync(`${root}${file}`, { idempotent: true });
  await FS.deleteAsync(previewRoot, { idempotent: true });
}
export async function clearVault(): Promise<void> {
  await FS.deleteAsync(root, { idempotent: true });
  await FS.deleteAsync(previewRoot, { idempotent: true });
}
