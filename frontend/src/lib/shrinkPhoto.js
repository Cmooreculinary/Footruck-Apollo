import { fitWithin, loadPicture } from "@/lib/logoImage";

const drawJpeg = (image, { width, height }) => new Promise((resolve) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  context.fillStyle = "#fff"; // JPEG has no see-through parts
  context.fillRect(0, 0, width, height);
  context.drawImage(image, 0, 0, width, height);
  canvas.toBlob(resolve, "image/jpeg", 0.85);
});

/** A photo over the limit comes back as a smaller JPEG that still reads well. Anything else comes back as it was. */
export const shrinkPhoto = async (file, maxBytes) => {
  if (file.size <= maxBytes || !(file.type.startsWith("image/") || /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name))) return file;
  const url = URL.createObjectURL(file);
  try {
    const image = await loadPicture(url);
    for (let longest = 2400; longest >= 1000; longest = Math.round(longest * 0.8)) {
      const small = await drawJpeg(image, fitWithin(image.naturalWidth, image.naturalHeight, longest));
      if (small && small.size <= maxBytes) return new File([small], `${file.name.replace(/\.[^.]+$/, "") || "photo"}.jpg`, { type: "image/jpeg" });
    }
  } catch { /* This browser cannot open it: the limit then says what is wrong. */ } finally {
    URL.revokeObjectURL(url);
  }
  return file;
};
