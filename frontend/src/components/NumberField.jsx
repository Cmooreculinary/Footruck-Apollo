import { useRef, useState } from "react";
import { fieldClass } from "@/components/PageShell";
import { parseAmount } from "@/lib/numbers.mjs";

const asNumber = (value) => (value === null || value === undefined || value === "" || !Number.isFinite(Number(value)) ? null : Number(value));
const asText = (number, money) => {
  const text = number === null ? "" : number.toLocaleString("en-US", { useGrouping: false, maximumFractionDigits: 10 });
  return money && /\.\d$/.test(text) ? `${text}0` : text; // $5.5 is $5.50
};

/**
 * A number box that keeps exactly what was typed. The parent gets a number, or null when the box
 * is empty or wrong. Keep the null: storing 0 instead would put "0" back in the box.
 * Money ("$" as prefix) typed as ".5" or "4,5" is written out as 0.50 and 4.50 when leaving the box.
 */
const NumberField = ({ id, label, value, onChange, prefix, suffix, hint, min, max, whole = false, required = false, error, hideLabel = false, className = "", onBlur, onFocus, ...input }) => {
  const incoming = asNumber(value);
  const money = prefix === "$";
  const rules = { min, max, whole, required };
  const box = useRef(null);
  const [focused, setFocused] = useState(false);
  const [touched, setTouched] = useState(false);
  // text: what is in the box. sent: the number the box stands for. seen: the parent's last value.
  const [state, setState] = useState(() => ({ text: asText(incoming, money), sent: incoming, seen: incoming }));

  // Only a change made by the parent (load, undo, reset) rewrites the box.
  if (incoming !== state.seen) {
    setState(incoming === state.sent ? { ...state, seen: incoming } : { text: asText(incoming, money), sent: incoming, seen: incoming });
  }

  const parsed = parseAmount(state.text, rules);
  // While someone is still typing, do not complain about "-" or about a number still below the minimum.
  const soFar = parseAmount(state.text, { whole }).value;
  const unfinished = /^[-−$.,\s]*$|[.,]$/.test(state.text) || (min != null && soFar !== null && soFar >= 0 && soFar < min);
  const own = parsed.error && (state.text ? !focused || !unfinished : touched && !focused) ? parsed.error : null;
  const problem = error || own;
  const describedBy = [hint && `${id}-hint`, problem && `${id}-error`].filter(Boolean).join(" ") || undefined;

  const type = (event) => {
    const text = event.target.value;
    const next = parseAmount(text, rules);
    setState((current) => ({ ...current, text, sent: next.value }));
    onChange?.(next.value, { text, error: next.error });
  };

  return (
    <div className={className}>
      <label htmlFor={id} className={hideLabel ? "sr-only" : "mb-1.5 block text-sm font-medium text-zinc-200"}>{label}</label>
      <div
        onClick={() => box.current?.focus()}
        className={`${fieldClass} flex items-center gap-2 !py-0 focus-within:outline focus-within:outline-2 focus-within:outline-[#EC5B13] ${problem ? "!border-red-400" : ""}`}
      >
        {prefix && <span aria-hidden="true" className="shrink-0 text-zinc-400">{prefix}</span>}
        <input
          {...input}
          ref={box}
          id={id}
          type="text"
          inputMode={whole ? "numeric" : "decimal"}
          autoComplete="off"
          value={state.text}
          required={required}
          onChange={type}
          onFocus={(event) => { setFocused(true); onFocus?.(event); }}
          onBlur={(event) => {
            setFocused(false);
            setTouched(true);
            if (money && parsed.value !== null && /^[.,]|[.,]\d$|,\d\d$/.test(state.text)) setState((current) => ({ ...current, text: asText(parsed.value, true) }));
            onBlur?.(event);
          }}
          aria-invalid={problem ? true : undefined}
          aria-describedby={describedBy}
          className="w-full min-w-0 flex-1 bg-transparent font-mono text-base text-white outline-none placeholder:text-zinc-500"
        />
        {suffix && <span aria-hidden="true" className="shrink-0 text-zinc-400">{suffix}</span>}
      </div>
      {hint && <p id={`${id}-hint`} className="mt-1 text-xs text-zinc-400">{hint}</p>}
      {problem && <p id={`${id}-error`} aria-live="polite" className="mt-1 text-sm text-red-300">{problem}</p>}
    </div>
  );
};

export default NumberField;
