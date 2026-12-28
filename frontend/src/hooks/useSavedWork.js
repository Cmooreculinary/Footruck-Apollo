import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { apiClient } from "@/lib/api";
import { drafts, same } from "@/lib/drafts.mjs";
import { signInPath } from "@/lib/nextPath.mjs";

const START = { status: "loading", value: undefined, base: undefined, saved: false, restored: false, error: "" };

/**
 * One saved thing for one tool: load it, edit it, save it, and never lose the edits.
 *
 *   const work = useSavedWork({ key, load, save, fromSaved, initial });
 *
 * key: names the draft; include the truck id where it matters. load(): resolves to the saved record
 * or null. save(value, options): resolves to the stored record, or false to cancel.
 * fromSaved(record): the record as the screen's value. initial: the value (or a function making it)
 * when nothing is saved. Values must be plain data (JSON).
 */
export default function useSavedWork({ key, load, save, fromSaved = (record) => record, initial }) {
  const { loading, user, draftOwner } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [state, setState] = useState(START);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  // Always the newest, so callbacks never act on an old copy.
  const current = useRef(START);
  const busy = useRef(false);
  const tool = useRef({});
  tool.current = { load, save, fromSaved, initial };

  const update = useCallback((next) => {
    current.current = next;
    setState(next);
  }, []);

  const keep = useCallback((next) => {
    const { owner, key: draftKey, value, base } = next;
    if (same(value, base)) drafts.remove(owner, draftKey);
    else {
      drafts.write(owner, draftKey, value, (message) => update({ ...current.current, error: message }));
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
        if (!restored) drafts.remove(owner, key);
        update({ status: "ready", owner, key, value: restored ? draft : base, base, saved: Boolean(record), restored, error: "" });
      })
      .catch((error) => { if (active) update({ ...START, status: "failed", error: error.message }); });
    return () => {
      active = false;
      drafts.flush();
    };
  }, [loading, draftOwner, key, attempt, update]);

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
    update({ ...now, value: now.base, restored: false, error: "" });
  }, [update]);

  const saveNow = async (options) => {
    const started = current.current;
    if (busy.current || started.status !== "ready") return false;
    busy.current = true;
    setSaving(true);
    update({ ...started, error: "" });
    const sent = started.value;
    try {
      const record = await tool.current.save(sent, options);
      if (record === false) return false;
      const base = record && typeof record === "object" ? tool.current.fromSaved(record) : sent;
      const now = current.current;
      // Still the same screen: what was typed while saving stays, as unsaved.
      if (now.owner === started.owner && now.key === started.key) {
        const unchanged = same(now.value, sent);
        const next = { ...now, base, value: unchanged ? base : now.value, saved: true, restored: false, error: "" };
        update(next);
        keep(next);
      } else if (same(drafts.read(started.owner, started.key), sent)) {
        drafts.remove(started.owner, started.key);
      }
      toast.success(apiClient.mode === "account" ? "Saved in your account" : "Saved on this device");
      return true;
    } catch (error) {
      drafts.flush();
      if (error.cancelled) return false;
      update({ ...current.current, error: error.message });
      toast.error("Not saved", {
        description: error.message,
        duration: error.sessionEnded ? 12000 : undefined,
        ...(error.sessionEnded && {
          action: { label: "Sign in", onClick: () => navigate(signInPath(location.pathname + location.search)) },
        }),
      });
      return false;
    } finally {
      busy.current = false;
      setSaving(false);
    }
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
    discard,
    signedIn: Boolean(user),
  };
}
