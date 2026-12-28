import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

const STOP_ON = ["wheel", "touchstart", "mousedown", "keydown"];

/**
 * A new screen opens at the top. Back and Forward return to where the person was, and keep
 * trying for a few seconds while the screen's content is still arriving.
 */
const ScrollManager = () => {
  const { key, pathname } = useLocation();
  const type = useNavigationType();
  const positions = useRef(new Map());
  const current = useRef({ key, pathname });
  const restoring = useRef(false);

  useEffect(() => {
    window.history.scrollRestoration = "manual";
    const remember = () => {
      if (!restoring.current) positions.current.set(current.current.key, window.scrollY);
    };
    window.addEventListener("scroll", remember, { passive: true });
    return () => window.removeEventListener("scroll", remember);
  }, []);

  useLayoutEffect(() => {
    const from = current.current;
    current.current = { key, pathname };
    if (from.key === key) return undefined;
    // A screen that only tidies its own address stays where it is.
    if (type === "REPLACE" && from.pathname === pathname) {
      positions.current.set(key, window.scrollY);
      return undefined;
    }
    const target = type === "POP" ? positions.current.get(key) || 0 : 0;
    window.scrollTo(0, target);
    if (!target) return undefined;

    restoring.current = true;
    const again = () => window.scrollTo(0, target);
    const watcher = new ResizeObserver(again);
    watcher.observe(document.body);
    const stop = () => {
      restoring.current = false;
      watcher.disconnect();
      clearTimeout(timer);
      STOP_ON.forEach((name) => window.removeEventListener(name, stop));
    };
    const timer = setTimeout(stop, 4000);
    STOP_ON.forEach((name) => window.addEventListener(name, stop, { passive: true }));
    return stop;
  }, [key, pathname, type]);

  return null;
};

export default ScrollManager;
