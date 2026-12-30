import ChangedElsewhere from "@/components/ChangedElsewhere";
import NextStep from "@/components/NextStep";
import { useAuth } from "@/contexts/AuthContext";

/**
 * One line that says where the work stands. Takes what useSavedWork or useDraft returns.
 * With useDraft there is no saved record, so it says nothing until something is typed.
 * Once a step of the plan is saved, it also points to the next step, unless next is false.
 */
const SaveStatus = ({ work, next = true, className = "" }) => {
  const { user, sessionEnded } = useAuth();
  if (work.status && work.status !== "ready") return null;
  // After a session ends by itself, what was saved is in the account, not here: claim neither.
  const where = user ? "Saved in your account" : sessionEnded ? "" : "Saved on this device";
  const restored = work.restored && work.dirty;
  const saving = work.saving === true; // useDraft's saving is a function, to call when a save begins
  let message = "";
  if (saving) message = "Saving…";
  else if (restored) message = "We kept your unsaved changes";
  else if (work.dirty || work.saved === false) message = "Not saved yet";
  else if (work.saved) message = where;

  return (
    <div className={`text-sm text-zinc-300 ${className}`} data-testid="save-status">
      <div className="flex flex-wrap items-center gap-x-3">
        <p role="status">{message}</p>
        {restored && (
          <button type="button" onClick={work.discard} className="inline-flex min-h-[44px] items-center font-semibold text-[#F4793B] underline" data-testid="discard-draft-btn">
            Throw them away
          </button>
        )}
        {next && work.saved && !work.dirty && !saving && <NextStep />}
      </div>
      {work.error && <p role="alert" className="mt-1 text-red-300">{work.error}</p>}
      {work.conflict !== undefined && <ChangedElsewhere conflict={work.conflict} onKeepMine={work.keepMine} onUseOther={work.useOther} onClose={work.decideLater} />}
    </div>
  );
};

export default SaveStatus;
