const MAX_AVATAR_BYTES = 150 * 1024;
const MAX_SOURCE_BYTES = 10 * 1024 * 1024;
const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

export class AvatarImageError extends Error {}

export async function resizeAvatar(file: File): Promise<string> {
  if (!allowedTypes.has(file.type)) throw new AvatarImageError("Choose a JPEG, PNG, or WebP image.");
  if (file.size > MAX_SOURCE_BYTES) throw new AvatarImageError("Choose an image smaller than 10 MB.");
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject): void => {
      const element = new Image();
      element.onload = (): void => resolve(element);
      element.onerror = (): void => reject(new AvatarImageError("Could not read this image."));
      element.src = url;
    });
    if (!image.naturalWidth || !image.naturalHeight) throw new AvatarImageError("Could not read this image.");
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const context = canvas.getContext("2d");
    if (!context) throw new AvatarImageError("Your browser cannot resize this image.");
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    context.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, 256, 256);
    const result = canvas.toDataURL("image/jpeg", 0.85);
    if (!result.startsWith("data:image/jpeg;base64,")) throw new AvatarImageError("Your browser cannot create a JPEG image.");
    const encoded = result.slice(result.indexOf(",") + 1);
    const size = (encoded.length * 3 / 4) - (encoded.endsWith("==") ? 2 : encoded.endsWith("=") ? 1 : 0);
    if (size > MAX_AVATAR_BYTES) throw new AvatarImageError("The resized photo is too large. Choose another image.");
    return result;
  } finally {
    URL.revokeObjectURL(url);
  }
}
