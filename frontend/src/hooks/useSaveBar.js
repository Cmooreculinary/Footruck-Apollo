import { useLayoutEffect, useState } from "react";

/**
 * For a page with its own Save bar at the bottom of the screen: give the bar this as its ref. Messages
 * then show above it, the footer ends above it, and nothing the browser scrolls to hides behind it.
 */
const useSaveBar = () => {
  const [bar, setBar] = useState(null);
  useLayoutEffect(() => {
    if (!bar) return undefined;
    const { style } = document.documentElement;
    const tell = () => style.setProperty("--save-bar", `${bar.offsetHeight}px`);
    const watch = new ResizeObserver(tell);
    tell();
    watch.observe(bar);
    return () => { watch.disconnect(); style.removeProperty("--save-bar"); };
  }, [bar]);
  return setBar;
};

export default useSaveBar;
