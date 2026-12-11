import axios from "axios";
import { Product } from "../models/Product";
import { pushCatalogueToAI } from "./aiService";

let lastSync: { status: "pending" | "synchronised" | "failed"; at: string | null; count: number; error: string | null } = {
  status: "pending", at: null, count: 0, error: null,
};
let syncQueue: Promise<void> = Promise.resolve();

export function getCatalogueSyncStatus() {
  return { ...lastSync, source: "mongodb" };
}

const SAFE_ERROR_MESSAGES = [
  "No active MongoDB products are available.",
  "AI catalogue synchronisation is not configured",
];

/** Return a non-sensitive diagnostic summary for sync failures without exposing secrets or URLs. */
export function describeSyncError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    if (error.response) {
      const status = error.response.status;
      const body = error.response.data as { detail?: unknown } | undefined;
      const detail = typeof body?.detail === "string" && body.detail.length <= 160 && !/bearer|token|mongodb|password|secret/i.test(body.detail)
        ? `: ${body.detail}`
        : "";
      return `HTTP ${status}${detail}`;
    }
    if (error.code) return `network:${error.code}`;
    return error.name || "AxiosError";
  }
  if (error instanceof Error) {
    if (SAFE_ERROR_MESSAGES.some((prefix) => error.message.startsWith(prefix))) {
      return error.message;
    }
    return error.name || "Error";
  }
  return "unknown";
}

export function synchroniseAiCatalogue(
  pushSnapshot: typeof pushCatalogueToAI = pushCatalogueToAI,
): Promise<boolean> {
  let succeeded = false;
  const current = syncQueue.then(async () => {
    try {
      const products = await Product.find({ active: true }).sort({ product_id: 1 }).lean();
      if (products.length === 0) throw new Error("No active MongoDB products are available.");
      const snapshot = products.map((product) => ({
        product_id: product.product_id,
        product_name: product.product_name,
        category: product.category,
        listed_sale_price_inr: product.listed_sale_price_inr,
        listed_regular_price_inr: product.listed_regular_price_inr,
        material_as_listed: product.material_as_listed,
        product_type: product.product_type,
        tags: product.tags ?? "",
        sustainability_evidence_note: product.sustainability_evidence_note ?? "",
        stock_quantity: product.stock_quantity ?? "Not provided",
        minimum_order_quantity: product.minimum_order_quantity ?? "Not provided",
        custom_branding_available: product.custom_branding_available ?? "Not provided",
        bulk_availability: product.bulk_availability ?? "Not provided",
        stock_status: product.stock_status ?? "Availability not verified",
        occasion_tags: product.occasion_tags ?? "",
        image_filename: product.image_filename ?? "",
        image_url_path: product.image_url_path ?? "",
        product_page_url: product.product_page_url ?? "",
        price_usage_note: product.price_usage_note ?? "",
        data_status: product.data_status ?? "pending_confirmation",
      }));
      await pushSnapshot(snapshot);
      lastSync = { status: "synchronised", at: new Date().toISOString(), count: snapshot.length, error: null };
      succeeded = true;
    } catch (error) {
      const reason = describeSyncError(error);
      lastSync = { status: "failed", at: null, count: 0, error: `AI catalogue synchronisation failed (${reason}).` };
      console.error(`AI catalogue synchronisation failed (${reason}).`);
    }
  });
  syncQueue = current.catch(() => undefined);
  return current.then(() => succeeded);
}
