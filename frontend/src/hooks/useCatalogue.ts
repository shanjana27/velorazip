import { useCallback, useEffect, useState } from "react";
import { catalogueApi } from "@/services/api";
import type { Product } from "@/types";

export type CatalogueStatus = "loading" | "ready" | "empty" | "error";

export function useCatalogue() {
  const [products, setProducts] = useState<Product[]>([]);
  const [status, setStatus] = useState<CatalogueStatus>("loading");
  const [requestNumber, setRequestNumber] = useState(0);
  const retry = useCallback(() => setRequestNumber((current) => current + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    setStatus("loading");

    catalogueApi.getAll(controller.signal).then((catalogue) => {
      if (controller.signal.aborted) return;
      setProducts(catalogue);
      setStatus(catalogue.length > 0 ? "ready" : "empty");
    }).catch(() => {
      if (!controller.signal.aborted) {
        setProducts([]);
        setStatus("error");
      }
    });

    return () => controller.abort();
  }, [requestNumber]);

  return { products, status, retry };
}
