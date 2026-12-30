// Unsaved changes, kept in this browser so a reload, a trip to another screen or signing in does
// not lose them. Each draft belongs to one person: a user id, or "device" when signed out.
const PREFIX = "apollo.draft:";
export const DRAFT_DELAY = 300;
export const DRAFT_FAILED = "This browser cannot keep your unsaved changes. Save them before you close this page.";

// Remembered choices, not work: losing one loses nothing.
const CHOICES = new Set(["recipe-open", "scaling"]);

// Where each kind of unsaved change came from.
const PATHS = {
  paint: "/paint-shop", kitchen: "/kitchen-builder", "equipment-list": "/kitchen-outfitter", customers: "/target-customer", dish: "/signature-dish",
  recipe: "/recipe-builder", "break-even": "/break-even", payroll: "/payroll", permit: "/paper-trail", "startup-budget": "/startup-budget",
};
/** The tools those unsaved changes are in, each once. */
export const draftPaths = (keys) => [...new Set(keys.map((key) => PATHS[key.split(":")[0]]).filter(Boolean))];

// Equal as saved data: key order and missing-versus-undefined do not matter.
const stable = (value) => JSON.stringify(value, (key, item) => (
  item && typeof item === "object" && !Array.isArray(item)
    ? Object.fromEntries(Object.keys(item).sort().map((name) => [name, item[name]]))
    : item
));
export const same = (a, b) => stable(a) === stable(b);

/** What to tell someone whose signed-out changes stayed on this device because their account already has unsaved changes there. */
export const stayedNotice = (names) => ({
  title: "Some unsaved changes were not moved",
  text: `Your account already has unsaved changes${names.length ? ` in ${names.join(", ")}` : ""}. What you typed while signed out is still on this device. Save your changes first, then move it from the Account page.`,
});

export const createDrafts = (getStorage = () => globalThis.localStorage, delay = DRAFT_DELAY) => {
  const pending = new Map(); // storage key -> { value, onError, base, timer }
  const homeless = new Map(); // storage key -> what the browser could not keep (full, or blocked). Lives as long as this page.
  const keyFor = (owner, key) => `${PREFIX}${owner}:${key}`;
  const attempt = (action, fallback) => {
    try { return action(getStorage()); } catch { return fallback; }
  };
  const cancel = (storageKey) => {
    clearTimeout(pending.get(storageKey)?.timer);
    pending.delete(storageKey);
  };
  const put = (storageKey, text) => {
    const kept = attempt((storage) => { storage.setItem(storageKey, text); return true; }, false);
    if (kept) homeless.delete(storageKey);
    else homeless.set(storageKey, text);
    return kept;
  };
  const commit = (storageKey) => {
    const entry = pending.get(storageKey);
    if (!entry) return;
    cancel(storageKey);
    if (!put(storageKey, JSON.stringify({ v: entry.value, at: Date.now(), b: entry.base }))) entry.onError?.(DRAFT_FAILED);
  };
  const flush = () => {
    [...pending.keys()].forEach(commit);
    [...homeless].forEach(([storageKey, text]) => put(storageKey, text)); // there may be room by now
  };
  const stored = (storageKey) => (homeless.has(storageKey)
    ? JSON.parse(homeless.get(storageKey))
    : attempt((storage) => JSON.parse(storage.getItem(storageKey)), null));
  const storageKeys = (owner) => [...new Set([
    ...homeless.keys(),
    ...attempt((storage) => Array.from({ length: storage.length }, (_, i) => storage.key(i)), []),
  ])].filter((key) => key?.startsWith(keyFor(owner, "")));
  const discard = (storageKey) => {
    cancel(storageKey);
    homeless.delete(storageKey);
    attempt((storage) => storage.removeItem(storageKey));
  };

  return {
    /** The draft's value, or undefined when there is none. */
    read(owner, key) {
      const storageKey = keyFor(owner, key);
      commit(storageKey);
      return stored(storageKey)?.v;
    },
    /** Which save the draft was started from, as given to write(). */
    base: (owner, key) => stored(keyFor(owner, key))?.b,
    write(owner, key, value, onError, base) {
      const storageKey = keyFor(owner, key);
      const waiting = pending.get(storageKey);
      // The timer is not restarted by each keystroke, so steady typing is still kept in time.
      if (waiting) Object.assign(waiting, { value, onError, base });
      else pending.set(storageKey, { value, onError, base, timer: setTimeout(() => commit(storageKey), delay) });
    },
    remove: (owner, key) => discard(keyFor(owner, key)),
    /**
     * A save worked: `sent` is safe now, and `base` names that save. What was typed since stays unsaved,
     * on top of it. shown: what the screen that sent it shows now. Leave it out when that screen is gone:
     * then what is kept here counts, as it may have been opened again. Returns what is still unsaved.
     */
    settle(owner, key, sent, base, shown) {
      const kept = this.read(owner, key);
      const newest = shown === undefined ? kept ?? sent : shown;
      if (!same(newest, sent)) {
        this.write(owner, key, newest, undefined, base);
        return newest;
      }
      if (same(kept ?? sent, sent)) discard(keyFor(owner, key)); // anything else is from another tab: not ours to drop
      return undefined;
    },
    /**
     * What was open as `from` is now saved as `to`. Anything typed while that save was on its way goes
     * along, on top of it. If nothing was, nothing unsaved is left at `to` either: it was replaced.
     */
    follow(owner, from, to, base, onError) {
      const typed = this.read(owner, from);
      if (typed === undefined) discard(keyFor(owner, to));
      else {
        this.write(owner, to, typed, onError, base);
        commit(keyFor(owner, to)); // it has its new place before the old one goes
      }
      if (to !== from) discard(keyFor(owner, from));
    },
    flush,
    /** Whether closing this page would lose work: something that is not saved and that the browser could not keep. */
    atRisk() {
      flush();
      return [...homeless.keys()].some((storageKey) => !CHOICES.has(storageKey.split(":").slice(2).join(":")));
    },
    /** The keys of what this person has not saved yet. */
    unsaved(owner) {
      flush();
      return storageKeys(owner).map((storageKey) => storageKey.slice(keyFor(owner, "").length)).filter((key) => !CHOICES.has(key));
    },
    clear(owner) {
      for (const storageKey of [...pending.keys()]) if (storageKey.startsWith(keyFor(owner, ""))) cancel(storageKey);
      storageKeys(owner).forEach(discard);
    },
    /** The keys where both owners have unsaved work that differs, so move() would leave it where it is. */
    clashes(from, to) {
      flush();
      return storageKeys(from).map((storageKey) => storageKey.slice(keyFor(from, "").length)).filter((key) => {
        const draft = stored(keyFor(from, key));
        const there = stored(keyFor(to, key));
        return !CHOICES.has(key) && Boolean(draft && there) && !same(draft.v, there.v);
      });
    },
    /**
     * Hands one owner's drafts to another, at sign-in. Unsaved work is never replaced: where both have
     * different work, both stay as they are, and those keys are returned.
     */
    move(from, to) {
      if (from === to) return [];
      flush();
      const stayed = [];
      for (const storageKey of storageKeys(from)) {
        const key = storageKey.slice(keyFor(from, "").length);
        const target = keyFor(to, key);
        const draft = stored(storageKey);
        const there = stored(target);
        delete draft?.b; // it names a save the new owner does not have
        if (draft && there && !CHOICES.has(key)) {
          if (!same(draft.v, there.v)) {
            stayed.push(key);
            continue;
          }
          // The same work twice. If the browser could not keep the account's copy, this is the only one a closed tab would not lose.
          if (homeless.has(target) && !homeless.has(storageKey)) continue;
        } else if (draft && !((there?.at ?? -1) > draft.at)) { // of two remembered choices, the newer stays
          const moved = put(target, JSON.stringify(draft));
          if (!moved && !homeless.has(storageKey)) continue; // the original stays in the browser, in case this tab is closed
        }
        discard(storageKey);
      }
      return stayed;
    },
  };
};

export const drafts = createDrafts();

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", drafts.flush);
  window.addEventListener("beforeunload", (event) => {
    if (!drafts.atRisk()) return;
    event.preventDefault(); // the browser asks whether to leave
    event.returnValue = true; // the same, for older browsers
  });
  document.addEventListener("visibilitychange", drafts.flush);
}
