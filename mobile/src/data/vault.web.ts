const prefix = "proofhabit.preview.image.";
export async function putImage(id: string, base64: string): Promise<void> {
  localStorage.setItem(prefix + id, base64);
}
export async function readImage(id: string): Promise<string> {
  const b = localStorage.getItem(prefix + id);
  if (!b) throw new Error("Photo unavailable.");
  return b;
}
export async function removeImage(id: string): Promise<void> {
  localStorage.removeItem(prefix + id);
}
export async function previewImage(id: string): Promise<string> {
  return `data:image/jpeg;base64,${await readImage(id)}`;
}
export async function removePreview(_uri: string): Promise<void> {}
export async function cleanVault(ids: string[]): Promise<void> {
  const keep = new Set(ids.map((id) => prefix + id));
  for (const key of Object.keys(localStorage))
    if (key.startsWith(prefix) && !keep.has(key)) localStorage.removeItem(key);
}
export async function clearVault(): Promise<void> {
  for (const key of Object.keys(localStorage))
    if (key.startsWith(prefix)) localStorage.removeItem(key);
}
