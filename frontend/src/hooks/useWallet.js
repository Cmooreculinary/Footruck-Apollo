import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { apiClient } from "@/lib/api";

// Practice money, panel reviews and time left: the account's when signed in, this device's when not.
// Null while loading.
const CHANGED = "apollo:wallet";
/** After a payment, every part of the screen that shows the wallet looks again. */
export const walletChanged = () => window.dispatchEvent(new Event(CHANGED));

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
    window.addEventListener(CHANGED, reload);
    return () => window.removeEventListener(CHANGED, reload);
  }, [reload]);

  return { wallet, setWallet, reload, error };
};
