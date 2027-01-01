import { useEffect, useState } from "react";
import { getStoreProductAvailability } from "../services/productService";

const EMPTY = {};

// The catalogue is global. Only request quantities for the products on this page.
// The key prevents a slow previous store response from enabling a purchase.
export function useStoreAvailability(storeId, productIds) {
  const ids = [...new Set(productIds.map(String))].join(",");
  const [attempt, setAttempt] = useState(0);
  const key = [storeId, ids, attempt].join(":");
  const [result, setResult] = useState({});
  const stock = result.key === key ? result.stock : EMPTY;

  useEffect(() => {
    if (!storeId || !ids) return;
    const controller = new AbortController();
    const { signal } = controller;
    const queue = ids.split(",");
    async function load() {
      while (queue.length && !signal.aborted) {
        const id = queue.shift();
        let entry;
        try {
          const data = await getStoreProductAvailability(storeId, id, signal);
          const quantity = Number(data.availableQuantity);
          if (
            data.availableQuantity == null ||
            !Number.isFinite(quantity) ||
            (data.storeId != null &&
              String(data.storeId) !== String(storeId)) ||
            (data.productId != null && String(data.productId) !== id)
          ) {
            throw new Error("Invalid store availability");
          }
          entry = {
            availableQuantity: Math.max(0, quantity),
            availabilityLoaded: true,
          };
        } catch {
          entry = { availabilityFailed: true, availabilityLoaded: false };
        }
        if (!signal.aborted) {
          setResult((previous) => ({
            key,
            stock: {
              ...(previous.key === key ? previous.stock : EMPTY),
              [id]: entry,
            },
          }));
        }
      }
    }
    // Leave capacity for the store list and cart even on a large catalogue.
    queueMicrotask(() => {
      const workers = Math.min(4, queue.length);
      for (let i = 0; i < workers; i++) void load();
    });
    return () => controller.abort();
  }, [storeId, ids, key]);

  return {
    stock,
    failed: Object.values(stock).some((item) => item.availabilityFailed),
    retry: () => setAttempt((n) => n + 1),
  };
}

export function useCartAvailability(storeId, items) {
  const { stock, failed, retry } = useStoreAvailability(
    storeId,
    items.map((item) => item.productId),
  );
  const pending = items.some((item) => !stock[item.productId]);
  const exceeds = items.some(
    (item) => item.quantity > stock[item.productId]?.availableQuantity,
  );
  const message = !items.length
    ? ""
    : !storeId
      ? "Waiting for a delivery store."
      : failed
        ? "Couldn't check stock for some items."
        : exceeds
          ? "Some quantities exceed this store's stock. Adjust your cart or choose another store."
          : pending
            ? "Checking stock at your store…"
            : "";
  return { stock, message, failed, retry };
}
