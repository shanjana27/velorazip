import { NextFunction, Request, Response } from "express";
import { Types } from "mongoose";
import { AuditEvent } from "../models/AuditEvent";
import { CommercialPricingRule, CommercialPricingKey } from "../models/CommercialPricingRule";
import { Product } from "../models/Product";
import { Supplier } from "../models/Supplier";
import { SupplierPricing } from "../models/SupplierPricing";
import { recordAdminAction } from "../services/adminAudit";
import {
  CommercialPricingRuleSchema,
  SupplierPricingSchema,
  SupplierSchema,
} from "../utils/adminValidate";

const pricingKeys: CommercialPricingKey[] = [
  "packaging",
  "customisation",
  "ribbon",
  "gift_card",
  "delivery",
  "gst",
];

export async function listSuppliers(_req: Request, res: Response, next: NextFunction) {
  try {
    const suppliers = await Supplier.find().sort({ name: 1 }).lean();
    res.json({ suppliers });
  } catch (error) {
    next(error);
  }
}

export async function createSupplier(req: Request, res: Response, next: NextFunction) {
  try {
    const data = SupplierSchema.parse(req.body);
    const supplier = await Supplier.create(data);
    await recordAdminAction({
      adminId: req.user!.id,
      action: "create_supplier",
      entityType: "supplier",
      entityId: supplier._id,
      newValues: { name: supplier.name, active: supplier.active },
    });
    res.status(201).json({ supplier });
  } catch (error) {
    if ((error as { code?: number }).code === 11000) {
      res.status(409).json({ error: "A supplier with this name already exists" });
      return;
    }
    next(error);
  }
}

export async function updateSupplier(req: Request, res: Response, next: NextFunction) {
  try {
    if (!Types.ObjectId.isValid(String(req.params.id))) {
      res.status(400).json({ error: "Invalid supplier id" });
      return;
    }
    const data = SupplierSchema.partial().strict().parse(req.body);
    if (!Object.keys(data).length) {
      res.status(400).json({ error: "Provide at least one supplier field to update" });
      return;
    }
    const supplier = await Supplier.findById(String(req.params.id));
    if (!supplier) {
      res.status(404).json({ error: "Supplier not found" });
      return;
    }
    const previousValues = { name: supplier.name, active: supplier.active };
    Object.assign(supplier, data);
    await supplier.save();
    await recordAdminAction({
      adminId: req.user!.id,
      action: "update_supplier",
      entityType: "supplier",
      entityId: supplier._id,
      previousValues,
      newValues: { name: supplier.name, active: supplier.active },
    });
    res.json({ supplier });
  } catch (error) {
    if ((error as { code?: number }).code === 11000) {
      res.status(409).json({ error: "A supplier with this name already exists" });
      return;
    }
    next(error);
  }
}

export async function listSupplierPricing(req: Request, res: Response, next: NextFunction) {
  try {
    const filter: Record<string, unknown> = {};
    if (typeof req.query.product_id === "string") {
      filter.product_id = req.query.product_id.toUpperCase();
    }
    if (typeof req.query.supplier_id === "string") {
      if (!Types.ObjectId.isValid(req.query.supplier_id)) {
        res.status(400).json({ error: "Invalid supplier_id" });
        return;
      }
      filter.supplier_id = req.query.supplier_id;
    }
    const pricing = await SupplierPricing.find(filter)
      .sort({ effective_from: -1, updated_at: -1 })
      .populate("supplier_id", "name active")
      .lean();
    res.json({ pricing });
  } catch (error) {
    next(error);
  }
}

export async function saveSupplierPricing(req: Request, res: Response, next: NextFunction) {
  try {
    const data = SupplierPricingSchema.parse(req.body);
    const [supplier, product] = await Promise.all([
      Supplier.findById(data.supplier_id),
      Product.findOne({ product_id: data.product_id }),
    ]);
    if (!supplier || !supplier.active) {
      res.status(404).json({ error: "Active supplier not found" });
      return;
    }
    if (!product) {
      res.status(404).json({ error: "Product not found" });
      return;
    }
    if (
      data.effective_from &&
      data.effective_until &&
      new Date(data.effective_until) <= new Date(data.effective_from)
    ) {
      res.status(400).json({ error: "effective_until must be after effective_from" });
      return;
    }
    const pricing = await SupplierPricing.create({
      ...data,
      effective_from: data.effective_from ? new Date(data.effective_from) : undefined,
      effective_until: data.effective_until ? new Date(data.effective_until) : undefined,
      updated_by: req.user!.id,
    });
    await recordAdminAction({
      adminId: req.user!.id,
      action: "record_supplier_pricing",
      entityType: "supplier_pricing",
      entityId: pricing._id,
      newValues: {
        supplier_id: pricing.supplier_id,
        product_id: pricing.product_id,
        status: pricing.status,
      },
    });
    res.status(201).json({ pricing });
  } catch (error) {
    next(error);
  }
}

export async function listCommercialPricing(_req: Request, res: Response, next: NextFunction) {
  try {
    const rules = await CommercialPricingRule.find().sort({ key: 1 }).lean();
    res.json({
      rules,
      available_keys: pricingKeys,
      unconfigured_keys: pricingKeys.filter((key) => !rules.some((rule) => rule.key === key)),
    });
  } catch (error) {
    next(error);
  }
}

export async function updateCommercialPricing(req: Request, res: Response, next: NextFunction) {
  try {
    const key = String(req.params.key) as CommercialPricingKey;
    if (!pricingKeys.includes(key)) {
      res.status(400).json({ error: "Unsupported commercial pricing key" });
      return;
    }
    const data = CommercialPricingRuleSchema.parse(req.body);
    if (data.status === "confirmed") {
      if (key === "gst" && (data.rate_percent === undefined || data.rate_percent === null)) {
        res.status(400).json({ error: "A confirmed GST rule requires a verified rate" });
        return;
      }
      if (key !== "gst" && (data.amount_inr === undefined || data.amount_inr === null)) {
        res.status(400).json({ error: "A confirmed charge requires a verified amount" });
        return;
      }
    }
    if (data.status === "not_applicable" && key === "gst" && data.rate_percent !== null && data.rate_percent !== undefined) {
      res.status(400).json({ error: "A GST rule marked not applicable cannot include a tax rate" });
      return;
    }
    if (data.status === "not_applicable" && key !== "gst" && data.amount_inr !== null && data.amount_inr !== undefined) {
      res.status(400).json({ error: "A charge marked not applicable cannot include an amount" });
      return;
    }
    const existing = await CommercialPricingRule.findOne({ key });
    const previousValues = existing
      ? { status: existing.status, amount_inr: existing.amount_inr, rate_percent: existing.rate_percent }
      : undefined;
    const rule = await CommercialPricingRule.findOneAndUpdate(
      { key },
      {
        $set: {
          ...data,
          key,
          effective_from: data.effective_from ? new Date(data.effective_from) : undefined,
          effective_until: data.effective_until ? new Date(data.effective_until) : undefined,
          updated_by: req.user!.id,
        },
      },
      { returnDocument: "after", upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );
    if (!rule) throw new Error("Commercial pricing rule could not be saved.");
    await recordAdminAction({
      adminId: req.user!.id,
      action: "update_commercial_pricing",
      entityType: "commercial_pricing",
      entityId: rule._id,
      previousValues,
      newValues: { status: rule.status, amount_inr: rule.amount_inr, rate_percent: rule.rate_percent },
    });
    res.json({ rule });
  } catch (error) {
    next(error);
  }
}

export async function listAuditEvents(req: Request, res: Response, next: NextFunction) {
  try {
    const page = Math.max(1, Math.min(10_000, Number(req.query.page) || 1));
    const limit = Math.max(1, Math.min(100, Number(req.query.limit) || 50));
    const filter: Record<string, unknown> = {};
    if (typeof req.query.entity_type === "string") filter.entity_type = req.query.entity_type;
    if (typeof req.query.action === "string") filter.action = req.query.action;
    const [events, total] = await Promise.all([
      AuditEvent.find(filter)
        .sort({ created_at: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate("admin_id", "name email")
        .lean(),
      AuditEvent.countDocuments(filter),
    ]);
    res.json({ events, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) {
    next(error);
  }
}
