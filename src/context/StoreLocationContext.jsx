import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import apiClient from "../services/apiClient";

const StoreLocationContext = createContext(null);

const SELECTED_STORE_KEY = "quickmart_selected_store_id";

function getSavedStoreId() {
  try {
    return localStorage.getItem(SELECTED_STORE_KEY) || "";
  } catch {
    return "";
  }
}

export function StoreLocationProvider({ children }) {
  const [stores, setStores] = useState([]);
  const [selectedStoreId, setSelectedStoreId] = useState(getSavedStoreId);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadStores = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await apiClient.get("/stores/online-eligible");

      const eligibleStores = Array.isArray(response.data)
        ? response.data.filter(
            (store) =>
              store?.id != null &&
              store.status === "ACTIVE" &&
              store.onlineFulfillmentEnabled === true,
          )
        : [];

      setStores(eligibleStores);

      const savedId = getSavedStoreId();

      const savedStoreExists = eligibleStores.some(
        (store) => String(store.id) === String(savedId),
      );

      if (savedId && !savedStoreExists) {
        localStorage.removeItem(SELECTED_STORE_KEY);
        setSelectedStoreId("");
      }

      return eligibleStores;
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          "Unable to load available stores. Please try again.",
      );

      throw requestError;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    Promise.resolve().then(async () => {
      if (!active) return;

      try {
        await loadStores();
      } catch {
        // Error is exposed through the context.
      }
    });

    return () => {
      active = false;
    };
  }, [loadStores]);

  const selectedStore = useMemo(
    () =>
      stores.find((store) => String(store.id) === String(selectedStoreId)) ||
      null,
    [stores, selectedStoreId],
  );

  const selectStore = useCallback(
    (storeId) => {
      const store = stores.find((item) => String(item.id) === String(storeId));

      if (!store) {
        throw new Error("Please select a valid online store.");
      }

      const id = String(store.id);

      localStorage.setItem(SELECTED_STORE_KEY, id);
      setSelectedStoreId(id);

      return store;
    },
    [stores],
  );

  const clearSelectedStore = useCallback(() => {
    localStorage.removeItem(SELECTED_STORE_KEY);
    setSelectedStoreId("");
  }, []);

  const value = useMemo(
    () => ({
      stores,
      selectedStore,
      selectedStoreId: selectedStore?.id ?? null,
      hasSelectedStore: Boolean(selectedStore),
      loading,
      error,
      selectStore,
      clearSelectedStore,
      refreshStores: loadStores,
    }),
    [
      stores,
      selectedStore,
      loading,
      error,
      selectStore,
      clearSelectedStore,
      loadStores,
    ],
  );

  return (
    <StoreLocationContext.Provider value={value}>
      {children}
    </StoreLocationContext.Provider>
  );
}

/* eslint-disable react-refresh/only-export-components */
export function useStoreLocation() {
  const context = useContext(StoreLocationContext);

  if (!context) {
    throw new Error(
      "useStoreLocation must be used inside StoreLocationProvider",
    );
  }

  return context;
}
