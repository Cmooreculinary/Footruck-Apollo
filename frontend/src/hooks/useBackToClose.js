import { useEffect, useRef } from "react";

// Each open pop-up gets one history entry, so the phone's Back button closes it instead of leaving
// the page. Entries are only added or removed in sync(), after React has settled, so that closing
// one pop-up and opening another (or React's double mount in development) never loses a step.
const open = [];
let goingBack = null;
let waiting = null;

const depth = () => window.history.state?.overlayDepth || 0;

const sync = () => {
  waiting = null;
  if (goingBack) return;
  const extra = depth() - open.length;
  if (extra > 0) {
    // Closed some other way: take our entry out again. popstate (or the timer) finishes the job.
    goingBack = setTimeout(arrived, 1000);
    window.history.go(-extra);
    return;
  }
  for (let level = depth() + 1; level <= open.length; level += 1) {
    window.history.pushState({ ...window.history.state, overlayDepth: level }, "");
  }
};

const later = () => {
  if (waiting === null) waiting = setTimeout(sync, 0);
};

function arrived() {
  clearTimeout(goingBack);
  goingBack = null;
  later();
}

const onPop = () => {
  if (goingBack) return arrived();
  // The person pressed Back: close whatever sits above the entry we landed on, top first.
  open.slice(depth()).reverse().forEach((entry) => entry.close());
  // If a pop-up refused to close, sync() gives it its entry back.
  later();
};

/** Resolves once a closed pop-up has left the history, so that going to another screen is not undone. */
export const overlaysClosed = () => new Promise((resolve) => {
  const check = () => (!goingBack && waiting === null && depth() <= open.length ? resolve() : setTimeout(check, 20));
  setTimeout(check, 20);
});

if (typeof window !== "undefined") {
  window.addEventListener("popstate", onPop);
  later(); // a reload with a pop-up open leaves its entry behind; take it out
}

/** While `isOpen`, the Back button calls `onClose` instead of leaving the page. */
const useBackToClose = (isOpen, onClose) => {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    if (!isOpen) return undefined;
    const entry = { close: () => close.current?.() };
    open.push(entry);
    later();
    return () => {
      open.splice(open.indexOf(entry), 1);
      later();
    };
  }, [isOpen]);
};

export default useBackToClose;
