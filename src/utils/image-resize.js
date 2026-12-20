/**
 * Browser-side photo prep: centre-crop to a square, scale down, and encode as JPEG so uploads stay
 * small (about 30 to 60 KB at the defaults) whatever the original was. Canvas can silently fall
 * back to PNG when a format is unsupported, so the result type is checked.
 */

export const PHOTO_SIZE = 400;
export const PHOTO_QUALITY = 0.85;
/** Largest original file we will even try to read. */
export const MAX_ORIGINAL_BYTES = 15 * 1024 * 1024;

const loadImage = (file) =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("That file could not be read as an image. Try a JPEG or PNG."));
    };
    image.src = url;
  });

/** @returns {Promise<Blob>} a square JPEG of PHOTO_SIZE pixels (smaller originals are not enlarged) */
export const resizeToJpeg = async (file, { size = PHOTO_SIZE, quality = PHOTO_QUALITY } = {}) => {
  if (!file?.type?.startsWith("image/")) throw new Error("Please choose an image file.");
  if (file.size > MAX_ORIGINAL_BYTES) throw new Error("That image is too large. Choose one under 15 MB.");

  const image = await loadImage(file);
  const side = Math.min(image.naturalWidth, image.naturalHeight);
  if (!side) throw new Error("That image has no size.");
  const target = Math.min(size, side);

  const canvas = document.createElement("canvas");
  canvas.width = target;
  canvas.height = target;
  const context = canvas.getContext("2d");
  const sx = (image.naturalWidth - side) / 2;
  const sy = (image.naturalHeight - side) / 2;
  context.drawImage(image, sx, sy, side, side, 0, 0, target, target);

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  if (!blob || blob.type !== "image/jpeg") throw new Error("This browser could not prepare the photo.");
  return blob;
};
