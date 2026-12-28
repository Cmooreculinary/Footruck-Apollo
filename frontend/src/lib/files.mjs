export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
export const MAX_DOCUMENTS = 25;

const EXTENSIONS = ["pdf", "png", "jpg", "jpeg", "webp", "heic", "heif", "doc", "docx", "txt"];
export const ACCEPT = EXTENSIONS.map((extension) => `.${extension}`).join(",");
export const LIMITS = "PDF, photos, Word or text files. Up to 2 MB each, and big photos are made smaller for you. 25 files, about 10 MB in all.";

const extensionOf = (name) => /\.([a-z0-9]+)$/i.exec(name || "")?.[1].toLowerCase() || "";

/** Why this file cannot be uploaded, or "". */
export const fileProblem = (file) => {
  if (!EXTENSIONS.includes(extensionOf(file.name))) return "That kind of file cannot be added. Use a PDF, a photo, a Word file or a text file.";
  if (!file.size) return "That file is empty.";
  if (file.size > MAX_UPLOAD_BYTES) return "That file is over the 2 MB limit.";
  return "";
};

/** A renamed file keeps its ending, so phones still know how to open it. */
export const keepExtension = (name, original) => {
  const clean = name.trim();
  const extension = extensionOf(original);
  return !clean || !extension || extensionOf(clean) === extension ? clean : `${clean}.${extension}`;
};

export const fileToDataUrl = (file) => new Promise((resolve, reject) => {
  const problem = fileProblem(file);
  if (problem) {
    reject(new Error(problem));
    return;
  }
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(new Error("That file could not be read."));
  reader.readAsDataURL(file);
});
