import { toast } from "sonner";

// What browsers say when a part of the app could not be fetched (Chrome, Firefox, Safari, styles).
const MISSING_FILE = /dynamically imported module|importing a module script failed|unable to preload css/i;
export const isMissingFile = (error) => MISSING_FILE.test(error?.message || "");

/** Whether our own site can be reached right now. */
export const isReachable = async () => {
  if (navigator.onLine === false) return false;
  try {
    return (await fetch("/manifest.webmanifest", { cache: "no-store" })).ok;
  } catch {
    return false;
  }
};

/** Says why a PDF was not made. Its maker is fetched when first used, so that can fail without a signal. */
export const pdfFailed = async (error) => {
  if (!isMissingFile(error)) toast.error("PDF not made", { description: error.message });
  else if (await isReachable()) {
    toast.error("PDF not made", {
      description: "The app was updated. Reload to get the newest version. Your work is kept.",
      duration: 12000,
      action: { label: "Reload", onClick: () => window.location.reload() },
    });
  } else toast.error("PDF not made", { description: "There is no connection right now. Try again when you have a signal." });
};
