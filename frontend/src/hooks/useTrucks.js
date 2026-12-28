import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { apiClient } from "@/lib/api";

const STORAGE_KEY = "apollo.truck";
const FIRST_TRUCK = { id: null, name: "My first truck" };

// A browser that blocks storage still works, it just forgets the choice.
const savedChoice = () => {
  try { return localStorage.getItem(STORAGE_KEY); } catch { return null; }
};
const keepChoice = (id) => {
  try {
    if (id) localStorage.setItem(STORAGE_KEY, id);
    else localStorage.removeItem(STORAGE_KEY);
  } catch { /* not kept */ }
};

// Which truck the owner is working on. The choice is kept so every tool opens the same truck.
export const useTrucks = () => {
  const { user, loading, authError } = useAuth();
  const userId = user?.user_id;
  const [trucks, setTrucks] = useState([FIRST_TRUCK]);
  const [truckId, setTruckId] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (loading) return undefined;
    let active = true;
    const start = async () => {
      const saved = savedChoice();
      // Stay on the chosen truck, so work never lands on the wrong one. The server checks who owns it.
      const chosenOnly = saved ? [FIRST_TRUCK, { id: saved, name: "Your chosen truck" }] : [FIRST_TRUCK];
      let list = authError ? chosenOnly : [FIRST_TRUCK];
      if (userId) {
        try {
          list = await apiClient.getTrucks();
        } catch {
          list = chosenOnly;
        }
      }
      if (!active) return;
      setTrucks(list);
      setTruckId(list.some((truck) => truck.id === saved) ? saved : null);
      setReady(true);
    };
    start();
    return () => { active = false; };
  }, [userId, loading, authError]);

  const chooseTruck = useCallback((id) => {
    keepChoice(id);
    setTruckId(id || null);
  }, []);

  const addTruck = async (name) => {
    const truck = await apiClient.createTruck(name);
    setTrucks((current) => [...current, truck]);
    chooseTruck(truck.id);
  };

  const removeTruck = async (id) => {
    await apiClient.deleteTruck(id);
    setTrucks((current) => current.filter((truck) => truck.id !== id));
    chooseTruck(null);
  };

  return { trucks, truckId, ready, chooseTruck, addTruck, removeTruck };
};
