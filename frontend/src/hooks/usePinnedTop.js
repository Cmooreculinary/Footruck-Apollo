import { useEffect, useRef } from "react";

const HEADER = 64;
const page = () => document.documentElement;

/** Watches the bars that stick below the header and keeps --pinned-top at their end. Returns how to stop. */
const watch = (bars) => {
  const measure = () => {
    // Bars that share the row with the controls, as on large screens, cover nothing, unless they say
    // that they lie on top of the controls (data-pins).
    const pinned = bars.filter((bar) => getComputedStyle(bar).position === "sticky" && (bar.offsetWidth > window.innerWidth * 0.6 || "pins" in bar.dataset));
    page().style.setProperty("--pinned-top", `${pinned.reduce((sum, bar) => sum + bar.offsetHeight, HEADER)}px`);
  };
  const watcher = new ResizeObserver(measure);
  bars.forEach((bar) => watcher.observe(bar));
  return () => {
    watcher.disconnect();
    page().style.removeProperty("--pinned-top");
  };
};

/**
 * For screens with more stuck to the top than the header. What the browser scrolls to, the next box
 * with the Tab key or a field with an error, then stops clear of those bars (see index.css).
 */
const usePinnedTop = (...refs) => {
  const watched = useRef({ bars: [], stop: null });
  useEffect(() => {
    const bars = refs.map((ref) => ref.current).filter(Boolean);
    const { current } = watched;
    if (bars.length === current.bars.length && bars.every((bar, index) => bar === current.bars[index])) return;
    current.stop?.();
    watched.current = { bars, stop: bars.length ? watch(bars) : null };
  });
  useEffect(() => () => {
    watched.current.stop?.();
    watched.current = { bars: [], stop: null };
  }, []);
};

export default usePinnedTop;
