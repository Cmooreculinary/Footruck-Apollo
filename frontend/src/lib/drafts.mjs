// Unsaved changes, kept in this browser so a reload, a trip to another screen or signing in does
// not lose them. Each draft belongs to one person: a user id, or "device" when signed out.
const PREFIX = "apollo.draft:";
export const DRAFT_DELAY = 300;
export const DRAFT_FAILED = "This browser could not keep your unsaved changes. Save before you leave this screen.";

// Remembered choices, not work: losing one loses nothing.
const CHOICES = new Set(["recipe-open", "scaling"]);

// Equal as saved data: key order and missing-versus-undefined do not matter.
const stable = (value) => JSON.stringify(value, (key, item) => (
  item && typeof item === "object" && !Array.isArray(item)
    ? Object.fromEntries(Object.keys(item).sort().map((name) => [name, item[name]]))
    : item
));
export const same = (a, b) => stable(a) === stable(b);

export const createDrafts = (getStorage = () => globalThis.localStorage, delay = DRAFT_DELAY) => {
  const pending = new Map(); // storage key -> { value, onError, base, timer }
  const keyFor = (owner, key) => `${PREFIX}${owner}:${key}`;
  const attempt = (action, fallback) => {
    try { return action(getStorage()); } catch { return fallback; }
  };
  const cancel = (storageKey) => {
    clearTimeout(pending.get(storageKey)?.timer);
    pending.delete(storageKey);
  };
  const commit = (storageKey) => {
    const entry = pending.get(storageKey);
    if (!entry) return;
    cancel(storageKey);
    try {
      getStorage().setItem(storageKey, JSON.stringify({ v: entry.value, at: Date.now(), b: entry.base }));
    } catch {
      entry.onError?.(DRAFT_FAILED);
    }
  };
  const flush = () => [...pending.keys()].forEach(commit);
  const stored = (storageKey) => attempt((storage) => JSON.parse(storage.getItem(storageKey)), null);
  const storageKeys = (owner) => attempt((storage) => (
    Array.from({ length: storage.length }, (_, i) => storage.key(i)).filter((key) => key.startsWith(keyFor(owner, "")))
  ), []);
  const discard = (storageKey) => {
    cancel(storageKey);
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
     * What was open as `from` is now saved as `to`. Anything typed while that save was on its way goes
     * along, on top of it. If nothing was, nothing unsaved is left at `to` either: it was replaced.
     */
    follow(owner, from, to, base) {
      const typed = this.read(owner, from);
      discard(keyFor(owner, from));
      if (typed === undefined) discard(keyFor(owner, to));
      else this.write(owner, to, typed, undefined, base);
    },
    flush,
    /** The keys of what this person has not saved yet. */
    unsaved(owner) {
      flush();
      return storageKeys(owner).map((storageKey) => storageKey.slice(keyFor(owner, "").length)).filter((key) => !CHOICES.has(key));
    },
    clear(owner) {
      for (const storageKey of [...pending.keys()]) if (storageKey.startsWith(keyFor(owner, ""))) cancel(storageKey);
      storageKeys(owner).forEach(discard);
    },
    /** Hands one owner's drafts to another, at sign-in. Where both have one, the newer stays. */
    move(from, to) {
      if (from === to) return;
      flush();
      for (const storageKey of storageKeys(from)) {
        const target = keyFor(to, storageKey.slice(keyFor(from, "").length));
        const draft = stored(storageKey);
        delete draft?.b; // it names a save the new owner does not have
        if (draft && !((stored(target)?.at ?? -1) > draft.at)) {
          const moved = attempt((storage) => { storage.setItem(target, JSON.stringify(draft)); return true; }, false);
          if (!moved) continue; // Keep the original rather than lose it.
        }
        discard(storageKey);
      }
    },
  };
};

export const drafts = createDrafts();

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", drafts.flush);
  window.addEventListener("beforeunload", drafts.flush);
  document.addEventListener("visibilitychange", drafts.flush);
}
