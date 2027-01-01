/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import apiClient from "../services/apiClient";
import { brandLabel } from "../brand";

const StoreLocationContext = createContext(null);
// Keep customers' existing preferences through the rebrand.
const SELECTED_STORE_KEY = "quickmart_selected_store_id";
const STORE_LIST_KEY = "vb_online_stores";
const MAX_AGE = 5 * 60 * 1000;

function eligibleStores(rows) {
  return rows
    .filter(
      (s) =>
        s?.id != null &&
        s.status === "ACTIVE" &&
        s.onlineFulfillmentEnabled === true,
    )
    .map((s) => ({ ...s, storeName: brandLabel(s.storeName) }));
}

function initialStores() {
  try {
    const cached = JSON.parse(sessionStorage.getItem(STORE_LIST_KEY));
    if (cached && Date.now() - cached.savedAt < MAX_AGE) {
      return eligibleStores(cached.stores);
    }
  } catch {
    // The store selector also works with browser storage disabled.
  }
  return [];
}

function initialChoice() {
  try {
    return localStorage.getItem(SELECTED_STORE_KEY) || "";
  } catch {
    return "";
  }
}

export function StoreLocationProvider({ children }) {
  const [stores, setStores] = useState(initialStores);
  const [choice, setChoice] = useState(initialChoice);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const request = useRef(null);

  const loadStores = useCallback(async () => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError("");
    try {
      const { data } = await apiClient.get("/stores/online-eligible", {
        signal: controller.signal,
        timeout: 10000,
      });
      if (controller.signal.aborted) return;
      const next = eligibleStores(data);
      setStores(next);
      // A choice made while refreshing takes priority over the initial preference.
      setChoice((id) =>
        next.some((s) => String(s.id) === id) ? id : String(next[0]?.id ?? ""),
      );
      if (!next.length) setError("No stores are available for delivery.");
      try {
        sessionStorage.setItem(
          STORE_LIST_KEY,
          JSON.stringify({ savedAt: Date.now(), stores: next }),
        );
      } catch {
        /* Storage is optional. */
      }
    } catch {
      if (!controller.signal.aborted) {
        setStores([]);
        setError("Couldn't load delivery stores.");
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    // Start once on mount, including in React development Strict Mode.
    let active = true;
    queueMicrotask(() => {
      if (active) void loadStores();
    });
    return () => {
      active = false;
      request.current?.abort();
      request.current = null;
    };
  }, [loadStores]);

  const selectedStore =
    stores.find((s) => String(s.id) === choice) ?? stores[0] ?? null;
  const selectedStoreId = selectedStore?.id ?? null;

  useEffect(() => {
    if (!selectedStoreId || loading) return;
    try {
      localStorage.setItem(SELECTED_STORE_KEY, String(selectedStoreId));
    } catch {
      /* Keep the current selection in memory. */
    }
  }, [selectedStoreId, loading]);

  function selectStore(id) {
    if (stores.some((s) => String(s.id) === String(id))) setChoice(String(id));
  }

  return (
    <StoreLocationContext.Provider
      value={{
        stores,
        selectedStore,
        selectedStoreId,
        hasSelectedStore: !!selectedStore,
        loading,
        error,
        selectStore,
        refreshStores: loadStores,
      }}
    >
      {children}
    </StoreLocationContext.Provider>
  );
}

export function useStoreLocation() {
  const context = useContext(StoreLocationContext);
  if (!context) throw new Error("StoreLocationProvider is missing.");
  return context;
}
