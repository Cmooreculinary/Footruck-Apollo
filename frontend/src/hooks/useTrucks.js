import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { apiClient } from "@/lib/api";

const STORAGE_KEY = "apollo.truck";
const FIRST_TRUCK = { id: null, name: "My first truck" };

// Which truck the owner is working on. The choice is kept so every tool opens the same truck.
export const useTrucks = () => {
  const { user, loading } = useAuth();
  const userId = user?.user_id;
  const [trucks, setTrucks] = useState([FIRST_TRUCK]);
  const [truckId, setTruckId] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (loading) return undefined;
    let active = true;
    const start = async () => {
      const saved = localStorage.getItem(STORAGE_KEY);
      let list = [FIRST_TRUCK];
      if (userId) {
        try {
          list = await apiClient.getTrucks();
        } catch {
          // Stay on the chosen truck, so work never lands on the wrong one. The server checks who owns it.
          if (saved) list = [FIRST_TRUCK, { id: saved, name: "Your chosen truck" }];
        }
      }
      if (!active) return;
      setTrucks(list);
      setTruckId(list.some((truck) => truck.id === saved) ? saved : null);
      setReady(true);
    };
    start();
    return () => { active = false; };
  }, [userId, loading]);

  const chooseTruck = useCallback((id) => {
    if (id) localStorage.setItem(STORAGE_KEY, id);
    else localStorage.removeItem(STORAGE_KEY);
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
