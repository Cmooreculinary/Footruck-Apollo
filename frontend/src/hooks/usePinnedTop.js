import { useEffect } from "react";

const HEADER = 64;

/**
 * Bars that stick below the header would hide what the browser scrolls to: the next box with the
 * Tab key, a field with an error. This keeps --pinned-top (index.css) at the end of those bars.
 * Bars that share the row with the controls, as on large screens, do not count.
 */
const usePinnedTop = (...bars) => {
  useEffect(() => {
    const page = document.documentElement;
    const found = bars.map((bar) => bar.current).filter(Boolean);
    const measure = () => {
      const pinned = found.filter((bar) => getComputedStyle(bar).position === "sticky" && bar.offsetWidth > window.innerWidth * 0.6);
      page.style.setProperty("--pinned-top", `${pinned.reduce((sum, bar) => sum + bar.offsetHeight, HEADER)}px`);
    };
    const watcher = new ResizeObserver(measure);
    found.forEach((bar) => watcher.observe(bar));
    return () => {
      watcher.disconnect();
      page.style.removeProperty("--pinned-top");
    };
  });
};

export default usePinnedTop;
