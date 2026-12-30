import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";
import useBackToClose from "@/hooks/useBackToClose";

const DialogBox = ({ onClose, title, actions, children, className = "" }) => {
  const box = useRef(null);
  const pressedOutside = useRef(false);
  const titleId = useId();

  useEffect(() => {
    const dialog = box.current;
    const opener = document.activeElement;
    const page = document.documentElement;
    const overflow = page.style.overflow;
    dialog.showModal();
    dialog.querySelector("[data-autofocus]")?.focus();
    page.style.overflow = "hidden";
    return () => {
      page.style.overflow = overflow;
      if (dialog.open) dialog.close();
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog
      ref={box}
      aria-labelledby={titleId}
      onCancel={(event) => {
        if (event.target !== box.current) return; // a file picker inside also fires "cancel"
        event.preventDefault();
        onClose();
      }}
      // The browser can close a dialog by itself (Escape twice); tell the parent, and if the
      // parent keeps it open (still saving, say), show it again.
      onClose={(event) => {
        if (event.target !== box.current || box.current.open) return;
        onClose();
        setTimeout(() => {
          if (box.current?.isConnected && !box.current.open) box.current.showModal();
        }, 50);
      }}
      onPointerDown={(event) => { pressedOutside.current = event.target === box.current; }}
      onClick={(event) => {
        if (event.target === box.current && pressedOutside.current) onClose();
      }}
      className={`!m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#1a232d] p-0 text-left text-zinc-100 shadow-2xl backdrop:bg-black/70 open:flex print:hidden ${className}`}
    >
      <div className="flex shrink-0 items-start justify-between gap-3 border-b border-white/10 py-2 pl-5 pr-2">
        <h2 id={titleId} className="min-w-0 break-words py-2 font-heading text-2xl leading-tight">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-zinc-300 hover:bg-white/10 hover:text-white">
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
      {/* flex-auto, not flex-1: WebKitGTK 2.52 (Safari's engine built for Linux) gives a 0% basis no height in a pop-up sized by its content, and the middle collapses. An iPhone did not show it; this is a guard. */}
      <div className="min-h-0 flex-auto overflow-y-auto overscroll-contain break-words px-5 py-4">{children}</div>
      {actions && <div className="flex shrink-0 flex-wrap justify-end gap-3 border-t border-white/10 px-5 py-3">{actions}</div>}
    </dialog>
  );
};

/**
 * A pop-up whose title and buttons stay put while the middle scrolls. Escape, the close button,
 * a tap outside and the phone's Back button all call `onClose`.
 */
const Dialog = ({ open, onClose, ...props }) => {
  useBackToClose(open, onClose);
  return open ? <DialogBox onClose={onClose} {...props} /> : null;
};

export default Dialog;
