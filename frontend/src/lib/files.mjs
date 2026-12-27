export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

export const fileToDataUrl = (file) => new Promise((resolve, reject) => {
  if (file.size > MAX_UPLOAD_BYTES) {
    reject(new Error("That file is over the 2 MB limit."));
    return;
  }
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(new Error("That file could not be read."));
  reader.readAsDataURL(file);
});
