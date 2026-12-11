import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as FS from "expo-file-system/legacy";
export interface Photo {
  uri: string;
  base64: string;
  source: "camera" | "gallery";
}
export async function removeScratch(uri: string): Promise<void> {
  if (FS.cacheDirectory && uri.startsWith(FS.cacheDirectory))
    await FS.deleteAsync(uri, { idempotent: true });
}
export async function normalizePhoto(
  uri: string,
  source: "camera" | "gallery",
  width: number,
  height: number,
  rotate = 0,
): Promise<Photo> {
  const context = ImageManipulator.manipulate(uri);
  if (rotate) context.rotate(rotate);
  if (Math.max(width, height) > 1600)
    context.resize(width >= height ? { width: 1600 } : { height: 1600 });
  const rendered = await context.renderAsync();
  const output = await rendered.saveAsync({
    format: SaveFormat.JPEG,
    compress: 0.8,
    base64: true,
  });
  if (!output.base64)
    throw new Error("This photo could not be normalized. Try another image.");
  if ((output.base64.length * 3) / 4 > 5 * 1024 * 1024) {
    await removeScratch(output.uri);
    throw new Error("The normalized image exceeds 5 MiB. Try a smaller photo.");
  }
  return { uri: output.uri, base64: output.base64, source };
}
export async function choosePhoto(
  source: "camera" | "gallery",
): Promise<Photo | null> {
  if (source === "camera") {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted)
      throw new Error(
        "Camera permission is unavailable. Choose a gallery photo instead, or enable the camera in phone settings.",
      );
  }
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ["images"],
    allowsEditing: true,
    quality: 1,
    exif: false,
  };
  const picked =
    source === "camera"
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  if (picked.canceled || !picked.assets[0]) return null;
  const asset = picked.assets[0];
  try {
    return await normalizePhoto(asset.uri, source, asset.width, asset.height);
  } finally {
    await removeScratch(asset.uri);
  }
}
