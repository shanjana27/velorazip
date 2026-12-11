import crypto from "crypto";
import fs from "fs";
import path from "path";
import { NextFunction, Request, Response } from "express";
import { Types } from "mongoose";
import { AuditEvent } from "../models/AuditEvent";
import { Hamper } from "../models/Hamper";
import { InventoryAdjustment } from "../models/InventoryAdjustment";
import { Order } from "../models/Order";
import { Product } from "../models/Product";
import { Quotation } from "../models/Quotation";
import { SupplierPricing } from "../models/SupplierPricing";
import { recordAdminAction } from "../services/adminAudit";
import { synchroniseAiCatalogue } from "../services/catalogueSync";
import { importVerifiedCatalogueRecords } from "../services/verifiedCatalogueImport";
import {
  AdminProductCreateSchema,
  AdminProductUpdateSchema,
  InventoryChangeSchema,
  ProductImageDataUrlSchema,
} from "../utils/adminValidate";

const imageDirectory =
  process.env.PRODUCT_IMAGES_DIR ??
  path.resolve(__dirname, "../../../Velora_Project_Assets/Velora_Project_Assets/product_images");
const initialCataloguePath = path.resolve(
  __dirname,
  "../../../Velora_Project_Assets/Velora_Project_Assets/catalogue/Velora_Final_Product_Catalogue.csv",
);

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '"' && quoted && text[index + 1] === '"') { cell += '"'; index += 1; }
    else if (char === '"') quoted = !quoted;
    else if (char === "," && !quoted) { row.push(cell); cell = ""; }
    else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      row.push(cell); cell = "";
      if (row.some((value) => value.length > 0)) rows.push(row);
      row = [];
    } else cell += char;
  }
  if (quoted) throw new Error("Verified catalogue CSV contains an unterminated quoted field.");
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

export function readVerifiedCatalogue(): Record<string, string>[] {
  const rows = parseCsv(fs.readFileSync(initialCataloguePath, "utf8").replace(/^\uFEFF/, ""));
  const headers = rows.shift();
  const required = ["product_id", "product_name", "category", "listed_sale_price_inr", "listed_regular_price_inr", "material_as_listed", "product_type", "tags", "sustainability_evidence_note", "stock_quantity", "minimum_order_quantity", "data_status", "price_usage_note", "custom_branding_available", "bulk_availability", "stock_status", "occasion_tags", "local_image_path", "image_available"];
  if (!headers || new Set(headers).size !== headers.length || required.some((field) => !headers.includes(field))) {
    throw new Error("Verified catalogue CSV has missing or duplicate required columns.");
  }
  const products = rows.map((cells, index) => {
    if (cells.length !== headers.length) throw new Error(`Catalogue row ${index + 2} has the wrong number of columns.`);
    return Object.fromEntries(headers.map((header, column) => [header, cells[column]]));
  });
  const ids = new Set<string>();
  for (const [index, product] of products.entries()) {
    const id = product.product_id.toUpperCase();
    const expected = `KOT${String(index + 1).padStart(3, "0")}`;
    if (id !== expected || ids.has(id)) throw new Error(`Verified catalogue row ${index + 2} has a missing, duplicate, or unexpected product ID.`);
    ids.add(id);
    if (product.local_image_path !== `velora_product_images/Final/${id}.jpg` ||
        product.image_available.toLowerCase() !== "true" ||
        !fs.existsSync(path.join(imageDirectory, `${id}.jpg`))) {
      throw new Error(`Verified catalogue image is missing or has an unexpected path for ${id}.`);
    }
    for (const field of ["product_name", "category", "material_as_listed", "product_type", "price_usage_note", "data_status"]) {
      if (!product[field].trim()) throw new Error(`Product ${id} is missing ${field}.`);
    }
    for (const field of ["listed_sale_price_inr", "listed_regular_price_inr"]) {
      const price = Number(product[field]);
      if (!Number.isFinite(price) || price < 0) throw new Error(`Product ${id} has an invalid ${field}.`);
    }
  }
  if (products.length !== 30) throw new Error(`Verified catalogue must contain exactly 30 products; found ${products.length}.`);
  return products;
}

async function syncAfterProductChange(res: Response): Promise<boolean> {
  if (await synchroniseAiCatalogue()) return true;
  res.status(503).json({
    error: "Product change is saved in MongoDB, but AI catalogue synchronisation failed. Recommendations are unavailable until synchronisation succeeds.",
    code: "AI_CATALOGUE_SYNC_FAILED",
    persisted: true,
  });
  return false;
}

function pagination(req: Request) {
  const page = Math.max(1, Math.min(10_000, Number(req.query.page) || 1));
  const limit = Math.max(1, Math.min(100, Number(req.query.limit) || 25));
  return { page, limit, skip: (page - 1) * limit };
}

function imageDataUrlToBytes(value: string) {
  const match = /^data:(image\/(?:png|jpeg));base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) throw new Error("Image must be PNG, JPG, or JPEG.");
  const validation = ProductImageDataUrlSchema.safeParse(value);
  if (!validation.success) throw new Error(validation.error.issues[0]?.message ?? "Invalid product image.");
  return {
    bytes: Buffer.from(match[2], "base64"),
    extension: match[1] === "image/png" ? "png" : "jpg",
  };
}

async function storeProductImage(productId: string, dataUrl: string) {
  const { bytes, extension } = imageDataUrlToBytes(dataUrl);
  await fs.promises.mkdir(imageDirectory, { recursive: true });
  const fileName = `${productId}_${crypto.randomUUID()}.${extension}`;
  const filePath = path.join(imageDirectory, fileName);
  await fs.promises.writeFile(filePath, bytes, { flag: "wx" });
  return { filePath, image_filename: fileName, image_url_path: `images/${fileName}` };
}

export async function listAdminProducts(req: Request, res: Response, next: NextFunction) {
  try {
    const { page, limit, skip } = pagination(req);
    const filter: Record<string, unknown> = {};
    if (typeof req.query.active === "string") {
      if (!["true", "false"].includes(req.query.active)) {
        res.status(400).json({ error: "active must be true or false" });
        return;
      }
      filter.active = req.query.active === "true";
    }
    if (typeof req.query.category === "string" && req.query.category.trim()) {
      filter.category = req.query.category.trim();
    }
    if (typeof req.query.search === "string" && req.query.search.trim()) {
      const escaped = req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [
        { product_id: { $regex: escaped, $options: "i" } },
        { product_name: { $regex: escaped, $options: "i" } },
        { category: { $regex: escaped, $options: "i" } },
      ];
    }
    const [products, total] = await Promise.all([
      Product.find(filter).sort({ product_id: 1 }).skip(skip).limit(limit).lean(),
      Product.countDocuments(filter),
    ]);
    res.json({ products, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) {
    next(error);
  }
}

export async function getAdminProduct(req: Request, res: Response, next: NextFunction) {
  try {
    const product = await Product.findOne({ product_id: String(req.params.productId).toUpperCase() }).lean();
    if (!product) {
      res.status(404).json({ error: "Product not found" });
      return;
    }
    res.json({ product });
  } catch (error) {
    next(error);
  }
}

export async function importCatalogue(req: Request, res: Response, next: NextFunction) {
  try {
    // Validate the complete trusted CSV before the first database write.
    let sourceProducts: Record<string, string>[];
    try {
      sourceProducts = readVerifiedCatalogue();
    } catch (error) {
      res.status(422).json({
        error: "Verified catalogue CSV validation failed; no products were imported.",
        details: error instanceof Error ? error.message : "Invalid catalogue file.",
      });
      return;
    }
    const { imported, skipped, failed } = await importVerifiedCatalogueRecords(sourceProducts);
    const syncOk = await synchroniseAiCatalogue();
    await recordAdminAction({
      adminId: req.user!.id,
      action: "import_catalogue",
      entityType: "system",
      entityId: new Types.ObjectId(req.user!.id),
      newValues: { imported_count: imported, skipped_count: skipped, failed_count: failed.length, source_count: sourceProducts.length },
    });
    res.status(syncOk ? 200 : 503).json({
      imported, skipped, failed, source_count: sourceProducts.length,
      synchronisation_status: syncOk ? "synchronised" : "failed",
      message: syncOk
        ? "Catalogue import completed without overwriting existing products."
        : "Import results are saved in MongoDB, but AI synchronisation failed.",
    });
  } catch (error) {
    next(error);
  }
}

export async function createAdminProduct(req: Request, res: Response, next: NextFunction) {
  let savedImagePath: string | undefined;
  let productSaved = false;
  try {
    const data = AdminProductCreateSchema.parse(req.body);
    if (await Product.exists({ product_id: data.product_id })) {
      res.status(409).json({ error: "A product with this product ID already exists" });
      return;
    }
    const { image_data_url, ...productData } = data;
    const image = image_data_url ? await storeProductImage(data.product_id, image_data_url) : undefined;
    savedImagePath = image?.filePath;
    const product = await Product.create({
      ...productData,
      ...(image ? { image_filename: image.image_filename, image_url_path: image.image_url_path } : {}),
      source: "admin",
      created_by: req.user!.id,
      updated_by: req.user!.id,
      inventory: { available_quantity: null, low_stock_threshold: null },
    });
    productSaved = true;
    await recordAdminAction({
      adminId: req.user!.id,
      action: "create_product",
      entityType: "product",
      entityId: product._id,
      newValues: { product_id: product.product_id, product_name: product.product_name },
    });
    if (!(await syncAfterProductChange(res))) return;
    res.status(201).json({ product });
  } catch (error) {
    if (savedImagePath && !productSaved) await fs.promises.unlink(savedImagePath).catch(() => undefined);
    next(error);
  }
}

export async function updateAdminProduct(req: Request, res: Response, next: NextFunction) {
  let savedImagePath: string | undefined;
  let productSaved = false;
  try {
    const data = AdminProductUpdateSchema.parse(req.body);
    const product = await Product.findOne({ product_id: String(req.params.productId).toUpperCase() });
    if (!product) {
      res.status(404).json({ error: "Product not found" });
      return;
    }
    const previousValues = {
      product_name: product.product_name,
      listed_sale_price_inr: product.listed_sale_price_inr,
      active: product.active,
    };
    const { image_data_url, ...fields } = data;
    let image: Awaited<ReturnType<typeof storeProductImage>> | undefined;
    if (image_data_url) {
      image = await storeProductImage(product.product_id, image_data_url);
      savedImagePath = image.filePath;
      product.image_filename = image.image_filename;
      product.image_url_path = image.image_url_path;
    }
    Object.assign(product, fields, { updated_by: req.user!.id });
    await product.save();
    productSaved = true;
    await recordAdminAction({
      adminId: req.user!.id,
      action: "update_product",
      entityType: "product",
      entityId: product._id,
      previousValues,
      newValues: {
        product_name: product.product_name,
        listed_sale_price_inr: product.listed_sale_price_inr,
        active: product.active,
      },
    });
    if (!(await syncAfterProductChange(res))) return;
    res.json({ product });
  } catch (error) {
    if (savedImagePath && !productSaved) await fs.promises.unlink(savedImagePath).catch(() => undefined);
    next(error);
  }
}

export async function deleteAdminProduct(req: Request, res: Response, next: NextFunction) {
  try {
    const product = await Product.findOne({ product_id: String(req.params.productId).toUpperCase() });
    if (!product) {
      res.status(404).json({ error: "Product not found" });
      return;
    }
    const [hamper, quotation, order, supplierPricing, stockHistory] = await Promise.all([
      Hamper.exists({ selected_products: product.product_id }),
      Quotation.exists({ "products.product_id": product.product_id }),
      Order.exists({ "order_snapshot.products.product_id": product.product_id }),
      SupplierPricing.exists({ product_id: product.product_id }),
      InventoryAdjustment.exists({ product_id: product.product_id }),
    ]);
    if (hamper || quotation || order || supplierPricing || stockHistory) {
      res.status(409).json({ error: "This product is referenced by saved business records. Deactivate it instead." });
      return;
    }
    await product.deleteOne();
    await recordAdminAction({
      adminId: req.user!.id,
      action: "delete_product",
      entityType: "product",
      entityId: product._id,
      previousValues: { product_id: product.product_id, product_name: product.product_name },
    });
    if (!(await syncAfterProductChange(res))) return;
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

export async function listInventory(req: Request, res: Response, next: NextFunction) {
  try {
    const { page, limit, skip } = pagination(req);
    const filter = req.query.search
      ? {
          $or: [
            { product_id: { $regex: String(req.query.search), $options: "i" } },
            { product_name: { $regex: String(req.query.search), $options: "i" } },
          ],
        }
      : {};
    const [products, total] = await Promise.all([
      Product.find(filter).select("product_id product_name category stock_status inventory active").sort({ product_id: 1 }).skip(skip).limit(limit).lean(),
      Product.countDocuments(filter),
    ]);
    res.json({ products, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) {
    next(error);
  }
}

export async function updateInventory(req: Request, res: Response, next: NextFunction) {
  const session = await Product.db.startSession();
  try {
    const data = InventoryChangeSchema.parse(req.body);
    let updatedProduct: Awaited<ReturnType<typeof Product.findOne>> = null;
    await session.withTransaction(async () => {
      const product = await Product.findOne({
        product_id: String(req.params.productId).toUpperCase(),
      }).session(session);
      if (!product) {
        const error = new Error("Product not found");
        Object.assign(error, { status: 404 });
        throw error;
      }
      const previous = product.inventory?.available_quantity ?? null;
      if (data.mode === "adjust" && previous === null) {
        const error = new Error("Set a verified opening stock quantity before applying an adjustment.");
        Object.assign(error, { status: 409 });
        throw error;
      }
      const nextQuantity = data.mode === "set" ? data.quantity : (previous as number) + data.quantity;
      if (nextQuantity < 0) {
        const error = new Error("Stock adjustment would make inventory negative.");
        Object.assign(error, { status: 409 });
        throw error;
      }
      product.inventory = {
        ...(product.inventory ?? {}),
        available_quantity: nextQuantity,
        low_stock_threshold: data.low_stock_threshold !== undefined
          ? data.low_stock_threshold
          : product.inventory?.low_stock_threshold ?? null,
        updated_by: new Types.ObjectId(req.user!.id),
      };
      product.stock_status = nextQuantity === 0 ? "Out of stock" : "Stock count confirmed";
      product.updated_by = new Types.ObjectId(req.user!.id);
      await product.save({ session });
      await InventoryAdjustment.create([{
        product_id: product.product_id,
        mode: data.mode,
        quantity_change: data.mode === "set" ? nextQuantity - (previous ?? 0) : data.quantity,
        previous_quantity: previous,
        new_quantity: nextQuantity,
        reason: data.reason,
        admin_id: req.user!.id,
      }], { session });
      await AuditEvent.create([{
        admin_id: req.user!.id,
        action: "update_inventory",
        entity_type: "inventory",
        entity_id: product._id,
        previous_values: { available_quantity: previous },
        new_values: { available_quantity: nextQuantity, reason: data.reason },
      }], { session });
      updatedProduct = product;
    });
    if (!(await syncAfterProductChange(res))) return;
    res.json({ product: updatedProduct });
  } catch (error) {
    const status = (error as { status?: number }).status;
    if (status) {
      res.status(status).json({ error: (error as Error).message });
      return;
    }
    next(error);
  } finally {
    await session.endSession();
  }
}

export async function listInventoryAdjustments(req: Request, res: Response, next: NextFunction) {
  try {
    const { page, limit, skip } = pagination(req);
    const filter = req.query.product_id ? { product_id: String(req.query.product_id).toUpperCase() } : {};
    const [adjustments, total] = await Promise.all([
      InventoryAdjustment.find(filter).sort({ created_at: -1 }).skip(skip).limit(limit).lean(),
      InventoryAdjustment.countDocuments(filter),
    ]);
    res.json({ adjustments, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) {
    next(error);
  }
}
