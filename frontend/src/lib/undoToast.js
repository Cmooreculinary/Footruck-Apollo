import { toast } from "sonner";

/**
 * Says what was just deleted and offers Undo for about 8 seconds. Delete first, then call this.
 * Do not call it while a Dialog is open: the pop-up covers the message, so close it first.
 */
export const undoToast = (message, onUndo) => {
  let undone = false;
  return toast(message, {
    duration: 8000,
    closeButton: false, // the app's round close button would sit on top of the message; swipe instead
    action: {
      label: "Undo",
      onClick: () => {
        if (undone) return;
        undone = true;
        onUndo();
      },
    },
  });
};
