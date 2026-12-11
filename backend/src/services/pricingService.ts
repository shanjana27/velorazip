import { getCatalogueProducts } from "./catalogue";

export class ProductUnavailableError extends Error {}

export interface ProductQuantity {
  product_id: string;
  quantity_per_hamper: number;
}

export function calculateHamperPrice(
  productPrices: number[],
  packagingCost = 0,
  customisationCost = 0,
  gstPercent = 0,
): number {
  if (
    productPrices.some((price) => !Number.isFinite(price) || price < 0) ||
    !Number.isFinite(packagingCost) ||
    packagingCost < 0 ||
    !Number.isFinite(customisationCost) ||
    customisationCost < 0 ||
    !Number.isFinite(gstPercent) ||
    gstPercent < 0 ||
    gstPercent > 100
  ) {
    throw new ProductUnavailableError("Catalogue price or pricing input is invalid.");
  }
  const taxableTotal = productPrices.reduce((sum, price) => sum + price, 0) +
    packagingCost + customisationCost;
  return Math.round((taxableTotal * (1 + gstPercent / 100) + Number.EPSILON) * 100) / 100;
}

export async function getHamperPrice(
  productIds: string[],
  packagingCost = 0,
  customisationCost = 0,
  gstPercent = 0,
  productQuantities: ProductQuantity[] = [],
): Promise<number> {
  const productPrices: number[] = [];
  if (productIds.length > 0) {
    const products = await getCatalogueProducts();
    const priceById = new Map(
      products.map((product) => [
        String(product.product_id).toUpperCase(),
        Number(product.listed_sale_price_inr),
      ])
    );
    const quantityById = new Map(
      productQuantities.map((item) => [item.product_id.toUpperCase(), item.quantity_per_hamper])
    );
    for (const id of productIds) {
      const price = priceById.get(id.toUpperCase());
      if (price === undefined || !Number.isFinite(price) || price < 0) {
        throw new ProductUnavailableError(`Product ${id} is not available in the current catalogue.`);
      }
      productPrices.push(price * (quantityById.get(id.toUpperCase()) ?? 1));
    }
  }
  return calculateHamperPrice(productPrices, packagingCost, customisationCost, gstPercent);
}
