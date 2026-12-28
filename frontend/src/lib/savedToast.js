import { toast } from "sonner";
import { apiClient } from "@/lib/api";
import { signInPath } from "@/lib/nextPath.mjs";
import { stepAfter } from "@/lib/planSteps.mjs";

/** Says where the work went. The first save of a step in the plan also offers the next step. */
export const savedToast = ({ first, path, navigate }) => {
  const next = first && stepAfter(path);
  toast.success(apiClient.mode === "account" ? "Saved in your account" : "Saved on this device", next ? {
    description: `Next: ${next.title}`,
    duration: 6000,
    action: { label: "Go", onClick: () => navigate(next.path) },
  } : undefined);
};

/** Why a save failed, for the person. kept: what they typed is still here. */
export const notSavedReason = (error, kept = false) => (
  error.sessionEnded && kept ? `${error.message} Your changes are kept on this device until then.` : error.message
);

/** For drafts: the browser could not keep what was typed. */
export const notKept = (message) => toast.error("Not saved yet", { description: message, duration: 12000 });

/** Says that something was not saved. When the sign-in has ended, it also offers the way back in. */
export const notSavedToast = (error, { title = "Not saved", kept, path, navigate, id }) => {
  toast.error(title, {
    id,
    description: notSavedReason(error, kept),
    ...(error.sessionEnded && { duration: 12000, action: { label: "Sign in", onClick: () => navigate(signInPath(path)) } }),
  });
};
