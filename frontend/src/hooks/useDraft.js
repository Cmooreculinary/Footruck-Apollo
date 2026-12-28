import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { drafts, same } from "@/lib/drafts.mjs";

const shownBy = ({ draft, start }) => (draft === undefined ? start : draft);

/**
 * A half-filled form that survives a reload, a trip to another screen and signing in. For tools
 * with lists, where each entry is saved on its own.
 *
 *   const draft = useDraft(key, initial);
 *
 * initial: an empty form, or the record being edited (put its id in the key). Wait for ready before
 * showing the form. clear() throws the changes away.
 * version: when that record was saved (its created_at). draft.base is then the save that the changes
 * were started from, for apiClient.
 * Saving: call saving() when a save begins, and what it returns once that save worked, with its
 * created_at. What was typed meanwhile stays unsaved, on top of it, and is returned.
 */
export default function useDraft(key, initial, version) {
  const { loading, draftOwner } = useAuth();
  // A function is run once for each key; a plain value is followed, so a late-loading record shows.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const made = useMemo(() => (typeof initial === "function" ? initial() : undefined), [key]);
  const start = typeof initial === "function" ? made : initial;
  const [state, setState] = useState({ ready: false, draft: undefined, restored: false, error: "" });
  const current = useRef({ ...state, start });
  Object.assign(current.current, { start, version });
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const update = useCallback((next) => {
    current.current = { ...current.current, ...next };
    setState((previous) => ({ ...previous, ...next }));
  }, []);

  useEffect(() => {
    if (loading) return undefined;
    const draft = drafts.read(draftOwner, key);
    const restored = draft !== undefined && !same(draft, current.current.start);
    update({
      ready: true, owner: draftOwner, key, draft: restored ? draft : undefined, restored, error: "",
      base: restored ? drafts.base(draftOwner, key) : undefined,
    });
    return () => drafts.flush();
  }, [loading, draftOwner, key, update]);

  const setValue = useCallback((next) => {
    const now = current.current;
    if (!now.ready) return;
    const value = typeof next === "function" ? next(now.draft === undefined ? now.start : now.draft) : next;
    if (same(value, now.start)) {
      drafts.remove(now.owner, now.key);
      update({ draft: undefined, restored: false });
    } else {
      const base = now.draft === undefined ? now.version : now.base;
      drafts.write(now.owner, now.key, value, (message) => update({ error: message }), base);
      update({ draft: value, base });
    }
  }, [update]);

  const clear = useCallback(() => {
    const now = current.current;
    if (!now.ready) return;
    drafts.remove(now.owner, now.key);
    update({ draft: undefined, restored: false, error: "" });
  }, [update]);

  const saving = useCallback(() => {
    const { owner, key: sentKey } = current.current;
    const sent = shownBy(current.current);
    return (base) => {
      const now = current.current;
      const here = mounted.current && now.owner === owner && now.key === sentKey;
      const left = drafts.settle(owner, sentKey, sent, base, here ? shownBy(now) : undefined);
      if (here) update({ draft: left, base, restored: false, error: "" });
      return left;
    };
  }, [update]);

  const ready = state.ready && state.owner === draftOwner && state.key === key;
  return {
    value: ready && state.draft !== undefined ? state.draft : start,
    setValue,
    ready,
    dirty: ready && state.draft !== undefined,
    restored: ready && state.restored,
    error: state.error,
    base: (ready && state.draft !== undefined ? state.base : undefined) ?? version,
    saving,
    clear,
    discard: clear,
  };
}
