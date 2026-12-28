import { useEffect, useRef } from "react";

const PAUSE = 5000;

/** Runs `action` when the person comes back to this tab, window or app, at most once in five seconds. */
export default function useOnReturn(action) {
  const latest = useRef(action);
  latest.current = action;

  useEffect(() => {
    let last = 0;
    const back = () => {
      if (document.visibilityState !== "visible" || Date.now() - last < PAUSE) return;
      last = Date.now();
      latest.current();
    };
    document.addEventListener("visibilitychange", back);
    window.addEventListener("focus", back);
    return () => {
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("focus", back);
    };
  }, []);
}
