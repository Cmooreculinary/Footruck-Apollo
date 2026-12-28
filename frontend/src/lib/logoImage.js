// Gets a picked picture ready to be a truck logo: checked, made smaller in the browser, and
// turned into plain pixels, so it fits in a saved design. Transparent parts stay transparent.
export const LOGO_ACCEPT = "image/png,image/jpeg,image/webp,image/svg+xml,.png,.jpg,.jpeg,.webp,.svg";
export const LOGO_LONGEST_SIDE = 1000;
// Characters of the stored picture. A design and its unsaved copy both live in the browser's storage.
export const LOGO_MAX_CHARS = 700_000;
export const NOT_A_PICTURE = "That file is not a picture we can use. Choose a JPG, PNG, WebP or SVG.";
const TOO_BIG_FILE = 30 * 1024 * 1024;

const TYPES = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", svg: "image/svg+xml" };

/** The picture type of a file, or null when it is not one we take. Some phones send no type, so the name counts too. */
export const logoType = ({ name = "", type = "" }) => (
  Object.values(TYPES).includes(type) ? type : (!type && TYPES[name.split(".").pop().toLowerCase()]) || null
);

/** The size to draw at: the longest side at most `longest`. A drawing (SVG) is also scaled up to it. */
export const fitWithin = (width, height, longest = LOGO_LONGEST_SIDE, enlarge = false) => {
  const scale = enlarge ? longest / Math.max(width, height) : Math.min(1, longest / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
};

export const loadPicture = (url) => new Promise((resolve, reject) => {
  const image = new Image();
  image.onload = () => resolve(image);
  image.onerror = () => reject(new Error(NOT_A_PICTURE));
  image.src = url;
});

const encode = (image, size, type) => {
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext("2d");
  context.drawImage(image, 0, 0, size.width, size.height);
  const webp = canvas.toDataURL("image/webp", 0.9);
  if (webp.startsWith("data:image/webp")) return webp;
  // Browsers that cannot write WebP: JPEG for photos, PNG where something may be see-through.
  return type === "image/jpeg" ? canvas.toDataURL("image/jpeg", 0.88) : canvas.toDataURL("image/png");
};

/** A data URL ready to save. Throws an Error with plain words when the file cannot be used. */
export const prepareLogo = async (file) => {
  const type = logoType(file);
  if (!type) throw new Error(NOT_A_PICTURE);
  if (file.size > TOO_BIG_FILE) throw new Error("That file is too big to open here. Choose one under 30 MB.");
  const url = URL.createObjectURL(file.type ? file : new Blob([file], { type }));
  try {
    const image = await loadPicture(url);
    const vector = type === "image/svg+xml";
    const width = image.naturalWidth || (vector ? LOGO_LONGEST_SIDE : 0);
    const height = image.naturalHeight || (vector ? LOGO_LONGEST_SIDE : 0);
    if (!width || !height) throw new Error(NOT_A_PICTURE);
    for (let longest = LOGO_LONGEST_SIDE; longest >= 200; longest = Math.round(longest * 0.75)) {
      const result = encode(image, fitWithin(width, height, longest, vector), type);
      if (result.length <= LOGO_MAX_CHARS) return result;
    }
    throw new Error("That picture is too detailed to keep. Try a simpler one.");
  } finally {
    URL.revokeObjectURL(url);
  }
};
