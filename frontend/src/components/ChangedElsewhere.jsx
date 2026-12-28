import Dialog from "@/components/Dialog";
import { secondaryButton } from "@/components/PageShell";
import { useAuth } from "@/contexts/AuthContext";

const when = (savedAt) => {
  const date = new Date(savedAt);
  if (!savedAt || Number.isNaN(date.getTime())) return "";
  const day = date.toDateString() === new Date().toDateString() ? "today" : date.toLocaleDateString("en-US", { month: "long", day: "numeric" });
  return `, ${day} at ${date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;
};

/** Two saves of the same thing. Neither is thrown away until the person picks. */
const ChangedElsewhere = ({ conflict, onKeepMine, onUseOther, onClose }) => {
  const { user } = useAuth();
  return (
    <Dialog
      open={Boolean(conflict)} onClose={onClose} title="Changed somewhere else"
      actions={(
        <>
          <button type="button" className={secondaryButton} onClick={onUseOther} data-testid="use-other-btn">Use the other one</button>
          <button type="button" className={secondaryButton} onClick={onKeepMine} data-testid="keep-mine-btn">Keep this screen</button>
        </>
      )}
    >
      <p>After you opened this here, it was saved {user ? "on another phone, computer or tab" : "in another tab"}{when(conflict?.savedAt)}.</p>
      <p className="mt-2">Which one do you want? The one you do not pick is thrown away.</p>
    </Dialog>
  );
};

export default ChangedElsewhere;
