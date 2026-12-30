import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import useOnReturn from "@/hooks/useOnReturn";
import { apiClient } from "@/lib/api";

// The last good answer, so a weak signal never makes someone's plan look empty.
let last = { owner: null, summary: undefined };

/**
 * What the owner has saved, in short: { summary, status, retry }.
 * status: "loading", "ready", or "failed". When it failed, error says why, and summary is what was seen last, if anything.
 */
export const useSummary = () => {
  const { user, loading, authError } = useAuth();
  const owner = user?.user_id || (authError ? "unreachable" : "device");
  const [state, setState] = useState({ status: "loading", summary: undefined });

  const load = useCallback(async (isCurrent = () => true) => {
    try {
      const summary = await apiClient.getSummary();
      last = { owner, summary };
      if (isCurrent()) setState({ status: "ready", summary });
    } catch (error) {
      if (isCurrent()) setState({ status: "failed", error, summary: last.owner === owner ? last.summary : undefined });
    }
  }, [owner]);

  useEffect(() => {
    if (loading) return undefined;
    let current = true;
    setState({ status: "loading", summary: undefined });
    load(() => current);
    return () => { current = false; };
  }, [load, loading]);

  useOnReturn(() => { if (!loading) load(); });

  return { ...state, retry: () => load() };
};
