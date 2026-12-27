import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { apiClient } from "@/lib/api";

// Simulated capital, panel reviews and Pro for the signed-in owner. Null while signed out or loading.
export const useWallet = () => {
  const { user } = useAuth();
  const [wallet, setWallet] = useState(null);
  const [error, setError] = useState("");
  const userId = user?.user_id;

  const reload = useCallback(async () => {
    if (!userId) {
      setWallet(null);
      return;
    }
    try {
      setWallet(await apiClient.getWallet());
      setError("");
    } catch (loadError) {
      setError(loadError.message);
    }
  }, [userId]);

  useEffect(() => {
    setWallet(null);
    reload();
  }, [reload]);

  return { wallet, setWallet, reload, error };
};
