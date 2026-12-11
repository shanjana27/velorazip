import { Request, Response, NextFunction } from "express";
import { Hamper } from "../models/Hamper";
import { getRecommendations } from "../services/aiService";
import { getHamperPrice } from "../services/pricingService";
import { getCatalogueProducts } from "../services/catalogue";
import { optimiseHamper as getOptimisedHamper } from "../services/aiService";
import { synchroniseAiCatalogue } from "../services/catalogueSync";
import {
  OptimiseHamperSchema,
  RecommendSchema,
  SaveHamperSchema,
  UpdateHamperSchema,
} from "../utils/validate";

function normalizeProductQuantities(
  productIds: string[],
  quantities: Array<{ product_id: string; quantity_per_hamper: number }> = []
) {
  const quantityById = new Map(quantities.map((item) => [item.product_id, item.quantity_per_hamper]));
  return productIds.map((product_id) => ({
    product_id,
    quantity_per_hamper: quantityById.get(product_id) ?? 1,
  }));
}

export async function recommend(req: Request, res: Response, next: NextFunction) {
  try {
    const payload = RecommendSchema.parse(req.body);
    if (!(await synchroniseAiCatalogue())) {
      res.status(503).json({ error: "AI recommendations are unavailable until the MongoDB catalogue is synchronised.", code: "AI_CATALOGUE_SYNC_FAILED" });
      return;
    }
    const result = await getRecommendations(payload) as Record<string, unknown>;
    const recommendations = Array.isArray(result.recommendations) ? result.recommendations : [];
    if (recommendations.length === 0) {
      res.json(result);
      return;
    }
    const products = await getCatalogueProducts();
    const productById = new Map(
      products.map((product) => [String(product.product_id ?? "").toUpperCase(), product])
    );
    const catalogueFields = new Set([
      "product_id", "product_name", "category", "listed_sale_price_inr",
      "listed_regular_price_inr", "material_as_listed", "product_type", "tags",
      "sustainability_evidence_note", "stock_quantity", "minimum_order_quantity",
      "custom_branding_available", "bulk_availability", "stock_status", "occasion_tags",
      "image_filename", "image_url_path", "product_page_url", "price_usage_note", "data_status",
    ]);
    const updatedRecommendations = recommendations.flatMap((recommendation) => {
      if (!recommendation || typeof recommendation !== "object") return [];
      const current = recommendation as Record<string, unknown>;
      const canonical = productById.get(String(current.product_id ?? "").toUpperCase());
      if (!canonical) return [];
      const aiScoring = Object.fromEntries(
        Object.entries(current).filter(([key]) => !catalogueFields.has(key))
      );
      return [{ ...canonical, ...aiScoring }];
    });
    res.json({ ...result, recommendations: updatedRecommendations });
  } catch (err) {
    next(err);
  }
}

export async function optimise(req: Request, res: Response, next: NextFunction) {
  try {
    const payload = OptimiseHamperSchema.parse(req.body);
    if (payload.min_items > payload.max_items) {
      res.status(400).json({ error: "min_items must be less than or equal to max_items" });
      return;
    }
    if (!(await synchroniseAiCatalogue())) {
      res.status(503).json({ error: "Hamper optimisation is unavailable until the MongoDB catalogue is synchronised.", code: "AI_CATALOGUE_SYNC_FAILED" });
      return;
    }
    const products = await getCatalogueProducts();
    const productById = new Map(products.map((product) => [String(product.product_id).toUpperCase(), product]));
    const recommendations = payload.recommendations.flatMap((recommendation) => {
      const productId = String(recommendation.product_id ?? "").toUpperCase();
      const canonical = productById.get(productId);
      return canonical ? [{ ...recommendation, ...canonical }] : [];
    });
    res.json(await getOptimisedHamper({ ...payload, recommendations }));
  } catch (err) {
    next(err);
  }
}

export async function createHamper(req: Request, res: Response, next: NextFunction) {
  try {
    const data = SaveHamperSchema.parse(req.body);
    const productQuantities = normalizeProductQuantities(data.selected_products, data.product_quantities);
    const totalPrice = await getHamperPrice(
      data.selected_products,
      data.packaging_cost_inr,
      data.customisation_cost_inr,
      data.gst_percent,
      productQuantities
    );
    const hamper = await Hamper.create({
      ...data,
      product_quantities: productQuantities,
      pricing_basis:
        data.packaging_cost_inr !== undefined ||
        data.customisation_cost_inr !== undefined ||
        data.gst_percent !== undefined
          ? "configured_charges"
          : "catalogue_listed_prices_only",
      user_id: req.user?.id,
      total_price_per_hamper_inr: totalPrice,
    });
    res.status(201).json({ ...hamper.toObject(), id: hamper._id.toString() });
  } catch (err) {
    next(err);
  }
}

export async function listHampers(req: Request, res: Response, next: NextFunction) {
  try {
    const hampers = await Hamper.find({ user_id: req.user?.id })
      .select("+personalisation.company_logo_data_url")
      .sort({ updated_at: -1 })
      .lean();
    res.json({
      hampers: hampers.map((hamper) => {
        const { company_logo_data_url, ...personalisation } = hamper.personalisation ?? {};
        return {
          ...hamper,
          personalisation: {
            ...personalisation,
            company_logo_uploaded: Boolean(company_logo_data_url),
            company_logo_data_url: null,
          },
          id: hamper._id.toString(),
        };
      }),
    });
  } catch (err) {
    next(err);
  }
}

export async function getHamper(req: Request, res: Response, next: NextFunction) {
  try {
    const hamper = await Hamper.findOne({ _id: req.params.id, user_id: req.user?.id })
      .select("+personalisation.company_logo_data_url");
    if (!hamper) { res.status(404).json({ error: "Hamper not found" }); return; }
    res.json({ ...hamper.toObject(), id: hamper._id.toString() });
  } catch (err) {
    next(err);
  }
}

export async function updateHamper(req: Request, res: Response, next: NextFunction) {
  try {
    const data = UpdateHamperSchema.parse(req.body);
    const hamper = await Hamper.findOne({ _id: req.params.id, user_id: req.user?.id })
      .select("+personalisation.company_logo_data_url");
    if (!hamper) { res.status(404).json({ error: "Hamper not found" }); return; }
    const selectedProducts = data.selected_products ?? hamper.selected_products;
    const productQuantities = data.product_quantities ??
      normalizeProductQuantities(selectedProducts, hamper.product_quantities);
    const productPositions = data.product_positions ??
      (hamper.product_positions ?? []).filter((position) => selectedProducts.includes(position.product_id));
    const validated = SaveHamperSchema.parse({
      ...hamper.toObject(),
      ...data,
      selected_products: selectedProducts,
      product_quantities: productQuantities,
      product_positions: productPositions,
    });
    Object.assign(hamper, validated, {
      pricing_basis:
        data.packaging_cost_inr !== undefined ||
        data.customisation_cost_inr !== undefined ||
        data.gst_percent !== undefined ||
        hamper.pricing_basis === "configured_charges"
          ? "configured_charges"
          : "catalogue_listed_prices_only",
    });
    hamper.total_price_per_hamper_inr = await getHamperPrice(
      validated.selected_products,
      validated.packaging_cost_inr,
      validated.customisation_cost_inr,
      validated.gst_percent,
      validated.product_quantities
    );
    await hamper.save();
    res.json({ ...hamper.toObject(), id: hamper._id.toString() });
  } catch (err) {
    next(err);
  }
}

export async function deleteHamper(req: Request, res: Response, next: NextFunction) {
  try {
    const hamper = await Hamper.findOneAndDelete({ _id: req.params.id, user_id: req.user?.id });
    if (!hamper) { res.status(404).json({ error: "Hamper not found" }); return; }
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}
