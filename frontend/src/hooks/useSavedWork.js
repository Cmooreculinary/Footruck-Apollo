import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import useOnReturn from "@/hooks/useOnReturn";
import { drafts, same } from "@/lib/drafts.mjs";
import { notSavedReason, notSavedToast, savedToast } from "@/lib/savedToast";

const START = { status: "loading", value: undefined, base: undefined, version: undefined, newest: undefined, saved: false, restored: false, conflict: null, error: "" };
// Which save this is: every save has its own time. "" means nothing was saved.
const versionOf = (record) => (record ? record.created_at : "");

/**
 * For tools that keep one record for each name. Saving under the name on screen checks the save it
 * was opened from; replacing another one was already agreed to; a new name should find nothing there.
 */
export const baseFor = ({ base, same: sameName, replacing }) => {
  if (base === undefined || sameName) return base;
  return replacing ? undefined : "";
};

/**
 * One saved thing for one tool: load it, edit it, save it, and never lose the edits.
 *
 *   const work = useSavedWork({ key, load, save, fromSaved, initial });
 *
 * key: names the draft; include the truck id where it matters. load(): resolves to the saved record
 * or null. save(value, options, { base }): resolves to the stored record, or false to cancel; pass
 * base on to apiClient, which refuses to wipe a newer save made on another phone or tab.
 * fromSaved(record): the record as the screen's value. initial: the value (or a function making it)
 * when nothing is saved. afterSave(record, options): runs after every save that worked.
 * onOther(value, options): the person chose the other save over this one.
 * Values must be plain data (JSON).
 */
export default function useSavedWork({ key, load, save, fromSaved = (record) => record, initial, afterSave, onOther }) {
  const { loading, user, draftOwner } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [state, setState] = useState(START);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  // Always the newest, so callbacks never act on an old copy.
  const current = useRef(START);
  const busy = useRef(false);
  const lastOptions = useRef(undefined);
  const tool = useRef({});
  tool.current = { load, save, fromSaved, initial, afterSave, onOther };

  const update = useCallback((next) => {
    current.current = next;
    setState(next);
  }, []);

  const keep = useCallback((next) => {
    const { owner, key: draftKey, value, base, version } = next;
    if (same(value, base)) drafts.remove(owner, draftKey);
    else {
      drafts.write(owner, draftKey, value, (message) => update({ ...current.current, error: message }), version);
    }
  }, [update]);

  useEffect(() => {
    if (loading) return undefined;
    let active = true;
    const owner = draftOwner;
    update(START);
    Promise.resolve()
      .then(() => tool.current.load())
      .then((record) => {
        if (!active) return;
        const { initial: start, fromSaved: read } = tool.current;
        const base = record ? read(record) : typeof start === "function" ? start() : start;
        const draft = drafts.read(owner, key);
        const restored = draft !== undefined && !same(draft, base);
        // Kept changes still belong to the save they were started from, even if there is a newer one now.
        const newest = versionOf(record);
        const version = (restored ? drafts.base(owner, key) : undefined) ?? newest;
        if (!restored) drafts.remove(owner, key);
        update({ ...START, status: "ready", owner, key, value: restored ? draft : base, base, version, newest, saved: Boolean(record), restored });
      })
      .catch((error) => { if (active) update({ ...START, status: "failed", error: error.message }); });
    return () => {
      active = false;
      drafts.flush();
    };
  }, [loading, draftOwner, key, attempt, update]);

  // Back on this screen after using another phone, tab or app: show what was saved there meanwhile.
  // Unsaved changes are never touched.
  useOnReturn(async () => {
    const before = current.current;
    if (before.status !== "ready" || before.version === undefined || busy.current || before.conflict || !same(before.value, before.base)) return;
    try {
      const record = await tool.current.load();
      const now = current.current;
      if (now !== before || !record || versionOf(record) === now.version) return;
      const base = tool.current.fromSaved(record);
      update({ ...now, value: base, base, version: record.created_at, newest: record.created_at, saved: true });
      toast("Updated with what you saved elsewhere");
    } catch { /* The next save will say if something is wrong. */ }
  });

  const setValue = useCallback((next) => {
    const now = current.current;
    if (now.status !== "ready") return;
    const value = typeof next === "function" ? next(now.value) : next;
    const changed = { ...now, value };
    update(changed);
    keep(changed);
  }, [update, keep]);

  const discard = useCallback(() => {
    const now = current.current;
    if (now.status !== "ready") return;
    drafts.remove(now.owner, now.key);
    update({ ...now, value: now.base, version: now.newest, restored: false, error: "" });
  }, [update]);

  const saveNow = async (options, { overwrite = false } = {}) => {
    const started = current.current;
    if (busy.current || started.status !== "ready") return false;
    busy.current = true;
    lastOptions.current = options;
    setSaving(true);
    update({ ...started, conflict: null, error: "" });
    const sent = started.value;
    try {
      const record = await tool.current.save(sent, options, { base: overwrite ? undefined : started.version });
      if (record === false) return false;
      const base = record && typeof record === "object" ? tool.current.fromSaved(record) : sent;
      const now = current.current;
      // Still the same screen: what was typed while saving stays, as unsaved.
      if (now.owner === started.owner && now.key === started.key) {
        const unchanged = same(now.value, sent);
        const next = { ...now, base, value: unchanged ? base : now.value, version: record?.created_at, newest: record?.created_at, saved: true, restored: false, error: "" };
        update(next);
        keep(next);
      } else {
        // Another one is on screen by now. What was typed there after this save began stays, on top of it.
        const left = drafts.read(started.owner, started.key);
        if (same(left, sent)) drafts.remove(started.owner, started.key);
        else if (left !== undefined) drafts.write(started.owner, started.key, left, undefined, record?.created_at);
      }
      savedToast({ first: !started.saved, path: location.pathname, navigate });
      await tool.current.afterSave?.(record, options);
      return true;
    } catch (error) {
      drafts.flush();
      if (error.cancelled) return false;
      if (error.status === 412) {
        update({ ...current.current, conflict: { savedAt: error.savedAt } });
        return false;
      }
      update({ ...current.current, error: notSavedReason(error, true) });
      notSavedToast(error, { kept: true, path: location.pathname + location.search, navigate });
      return false;
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  // Two saves of the same thing: this screen's, or the one from the other phone or tab.
  const keepMine = () => saveNow(lastOptions.current, { overwrite: true });
  const useOther = () => {
    const now = current.current;
    drafts.remove(now.owner, now.key);
    tool.current.onOther?.(now.value, lastOptions.current);
    setAttempt((count) => count + 1);
  };

  const ready = state.status === "ready";
  return {
    value: state.value,
    setValue,
    status: state.status,
    error: state.error,
    retry: () => setAttempt((count) => count + 1),
    dirty: ready && !same(state.value, state.base),
    saving,
    save: saveNow,
    saved: state.saved,
    restored: state.restored,
    conflict: state.conflict,
    keepMine,
    useOther,
    decideLater: () => update({ ...current.current, conflict: null }),
    discard,
    signedIn: Boolean(user),
  };
}
