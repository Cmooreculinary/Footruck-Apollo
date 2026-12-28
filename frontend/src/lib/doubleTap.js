// A double tap must not also press whatever slid under the finger after the first tap: two quick taps
// on a trash can would delete the next row too.
const PAUSE = 350; // what phones themselves take for a double tap
const NEAR = 16;
const control = (node) => node.closest?.('button, a[href], summary, [role="button"], [role="tab"]') || null;

let last = { at: 0, x: 0, y: 0, pressed: null };
const forget = () => { last.pressed = null; };

/**
 * The second of two quick taps in one spot only counts on the control that took the first. A button
 * that turns into its own opposite (add, then remove) has data-steady and takes one tap at a time.
 */
export const guardDoubleTaps = (page = document) => {
  page.addEventListener("click", (event) => {
    if (!event.detail) return; // from the keyboard or from code
    const pressed = control(event.target);
    const { clientX: x, clientY: y } = event;
    const quick = event.timeStamp - last.at < PAUSE && Math.abs(x - last.x) < NEAR && Math.abs(y - last.y) < NEAR;
    if (quick && last.pressed && pressed && (pressed !== last.pressed || "steady" in pressed.dataset)) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    last = { at: event.timeStamp, x, y, pressed };
  }, true);
  // After scrolling by hand, the next tap is on something else on purpose.
  for (const gesture of ["wheel", "touchmove"]) page.addEventListener(gesture, forget, { capture: true, passive: true });
};
