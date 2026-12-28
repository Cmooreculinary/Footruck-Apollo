import { useAuth } from "@/contexts/AuthContext";

/**
 * One line that says where the work stands. Takes what useSavedWork or useDraft returns.
 * With useDraft there is no saved record, so it says nothing until something is typed.
 */
const SaveStatus = ({ work, className = "" }) => {
  const { user, sessionEnded } = useAuth();
  if (work.status && work.status !== "ready") return null;
  // After a session ends by itself, what was saved is in the account, not here: claim neither.
  const where = user ? "Saved in your account" : sessionEnded ? "" : "Saved on this device";
  const restored = work.restored && work.dirty;
  let message = "";
  if (work.saving) message = "Saving…";
  else if (restored) message = "We kept your unsaved changes";
  else if (work.dirty || work.saved === false) message = "Not saved yet";
  else if (work.saved) message = where;

  return (
    <div className={`text-sm text-zinc-300 ${className}`} data-testid="save-status">
      <p role="status" className="inline">{message}</p>
      {restored && (
        <button type="button" onClick={work.discard} className="ml-2 inline-flex min-h-[44px] items-center px-1 font-semibold text-[#F4793B] underline" data-testid="discard-draft-btn">
          Throw them away
        </button>
      )}
      {work.error && <p role="alert" className="mt-1 text-red-300">{work.error}</p>}
    </div>
  );
};

export default SaveStatus;
