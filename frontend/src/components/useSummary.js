import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { apiClient } from "@/lib/api";

/** What the owner has saved, in short. Undefined while loading; null when nothing could be read. */
export const useSummary = () => {
  const { user, loading } = useAuth();
  const [summary, setSummary] = useState(undefined);
  const userId = user?.user_id;

  useEffect(() => {
    if (loading) return undefined;
    let current = true;
    setSummary(undefined);
    Promise.resolve()
      .then(() => apiClient.getSummary())
      .then((result) => { if (current) setSummary(result || null); })
      .catch(() => { if (current) setSummary(null); });
    return () => { current = false; };
  }, [userId, loading]);

  return summary;
};
