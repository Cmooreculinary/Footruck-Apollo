import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { apiClient } from "@/lib/api";

// Simulated capital, panel reviews and Pro: the account's when signed in, this device's when not.
// Null while loading.
export const useWallet = () => {
  const { user, loading } = useAuth();
  const [wallet, setWallet] = useState(null);
  const [error, setError] = useState("");
  const userId = user?.user_id;

  const reload = useCallback(async () => {
    if (loading) return;
    try {
      setWallet(await apiClient.getWallet());
      setError("");
    } catch (loadError) {
      setError(loadError.message);
    }
  }, [userId, loading]);

  useEffect(() => {
    setWallet(null);
    reload();
  }, [reload]);

  return { wallet, setWallet, reload, error };
};
