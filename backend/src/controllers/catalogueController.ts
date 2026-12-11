import { Request, Response, NextFunction } from "express";
import { getCatalogueProduct, getCatalogueProducts } from "../services/catalogue";

export async function listProducts(req: Request, res: Response, next: NextFunction) {
  try {
    const { category, material, min_price, max_price, search } = req.query;
    let products = await getCatalogueProducts();

    if (category) {
      products = products.filter((p) =>
        String(p.category ?? "").toLowerCase() === String(category).toLowerCase()
      );
    }
    if (material) {
      products = products.filter((p) =>
        String(p.material_as_listed ?? "").toLowerCase().includes(String(material).toLowerCase())
      );
    }
    if (min_price !== undefined) {
      const minPrice = Number(min_price);
      if (!Number.isFinite(minPrice) || minPrice < 0) {
        res.status(400).json({ error: "min_price must be a non-negative number" });
        return;
      }
      products = products.filter((p) => Number(p.listed_sale_price_inr) >= minPrice);
    }
    if (max_price !== undefined) {
      const maxPrice = Number(max_price);
      if (!Number.isFinite(maxPrice) || maxPrice < 0) {
        res.status(400).json({ error: "max_price must be a non-negative number" });
        return;
      }
      products = products.filter((p) => Number(p.listed_sale_price_inr) <= maxPrice);
    }
    if (search) {
      const needle = String(search).trim().toLowerCase();
      products = products.filter((p) =>
        [p.product_name, p.product_id, p.category].some((value) =>
          String(value ?? "").toLowerCase().includes(needle)
        )
      );
    }

    res.json({ products });
  } catch (err) {
    if ((err as { code?: string }).code === "CATALOGUE_UNAVAILABLE") {
      res.status(503).json({ error: (err as Error).message, code: "CATALOGUE_UNAVAILABLE" });
      return;
    }
    next(err);
  }
}

export async function getProduct(req: Request, res: Response, next: NextFunction) {
  try {
    const product = await getCatalogueProduct(String(req.params.productId));
    if (!product) { res.status(404).json({ error: "Product not found" }); return; }
    res.json(product);
  } catch (err) {
    if ((err as { code?: string }).code === "CATALOGUE_UNAVAILABLE") {
      res.status(503).json({ error: (err as Error).message, code: "CATALOGUE_UNAVAILABLE" });
      return;
    }
    next(err);
  }
}
