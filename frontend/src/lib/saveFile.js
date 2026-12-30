/** Hands the person a file: `contents` is text. */
export const saveFile = (name, contents, type = "application/json") => {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([contents], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000); // an iPhone asks first, and needs the file after the answer
};
export const saveJson = (name, value) => saveFile(name, JSON.stringify(value, null, 2));
