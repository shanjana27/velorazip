import type { Product } from "@/types";

// Product IDs that have a transparent PNG cutout in /cutouts/
const CUTOUT_IDS = new Set([
  "KOT001","KOT002","KOT003","KOT004","KOT005",
  "KOT006","KOT007","KOT008","KOT009","KOT010",
  "KOT011","KOT012","KOT013","KOT014","KOT015",
  "KOT016","KOT017","KOT018","KOT019","KOT020",
  "KOT021","KOT022","KOT023","KOT024","KOT025",
  "KOT026","KOT027","KOT028","KOT029","KOT030",
]);

/**
 * Returns the original JPEG URL via the AI-service proxy.
 * Used for product cards, thumbnails, and anywhere a JPEG is fine.
 */
export function getProductImageUrl(
  product: Pick<Product, "image_url_path">
): string | null {
  if (!product.image_url_path) return null;
  return `/${product.image_url_path.replace(/^\/+/, "")}`;
}

/**
 * Returns { cutout, original } for the hamper canvas.
 * cutout = transparent PNG from /cutouts/ (preferred)
 * original = JPEG via proxy (fallback)
 */
export function getProductImageUrls(
  product: Pick<Product, "product_id" | "image_url_path">
): { cutout: string | null; original: string | null } {
  const id = (product.product_id ?? "").toUpperCase();
  const cutout = CUTOUT_IDS.has(id) ? `/cutouts/${id}.png` : null;
  const original = getProductImageUrl(product);
  return { cutout, original };
}
