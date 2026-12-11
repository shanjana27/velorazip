import { randomUUID } from "crypto";
import fs from "fs";
import path from "path";
import PDFDocument from "pdfkit";
import { pipeline } from "stream/promises";
import { NextFunction, Request, Response } from "express";
import { Types } from "mongoose";
import { Hamper } from "../models/Hamper";
import { IQuotation, Quotation } from "../models/Quotation";
import { QuotationSchema } from "../utils/validate";
import { getCatalogueProducts } from "../services/catalogue";

const assetsDirectory = path.resolve(__dirname, "../../../Velora_Project_Assets/Velora_Project_Assets");
const quotationsDirectory = path.join(assetsDirectory, "quotations");
const priceNote =
  "Listed catalogue prices only; bulk pricing, packaging, customisation, delivery, and tax are pending confirmation.";

function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function formatCurrency(value: number): string {
  return `INR ${value.toFixed(2)}`;
}

async function createQuotationPdf(filePath: string, quotation: IQuotation): Promise<void> {
  const document = new PDFDocument({ margin: 48, size: "A4" });
  const completed = pipeline(document, fs.createWriteStream(filePath));
  const company = quotation.company_details;

  document.fillColor("#6f2839").fontSize(21).text("VELORA", { characterSpacing: 3 });
  document.fillColor("#4c3933").fontSize(11).text("Corporate gifting · Quotation estimate");
  document.moveDown(0.7);
  document.fontSize(10).text(`Reference: ${quotation.quotation_reference}`);
  document.text(`Issue date: ${quotation.generated_at.toISOString().slice(0, 10)}`);
  document.text(`Hamper: ${quotation.hamper_name}`);
  document.text(`Occasion: ${quotation.occasion}`);
  document.text(`Recipients: ${quotation.recipient_count}`);
  document.text(`Required delivery date: ${company.required_delivery_date}`);
  document.moveDown(0.7);

  document.fillColor("#6f2839").fontSize(13).text("Company and contact");
  document.fillColor("#4c3933").fontSize(9);
  document.text(`${company.legal_name} · ${company.contact_person}`);
  document.text(`${company.email} · ${company.phone}`);
  document.text(`Billing address: ${company.billing_address}`);
  document.text(`Delivery address: ${company.delivery_address}`);
  if (company.gstin) document.text(`GSTIN provided: ${company.gstin}`);
  document.moveDown(0.8);

  document.fillColor("#6f2839").fontSize(13).text("Hamper personalisation");
  document.fillColor("#4c3933").fontSize(9);
  if (quotation.personalisation.company_name) {
    document.text(`Company branding: ${quotation.personalisation.company_name}`);
  }
  document.text(quotation.personalisation.ribbon_enabled
    ? `Ribbon: ${quotation.personalisation.ribbon_colour} · ${quotation.personalisation.ribbon_style}`
    : "Ribbon: not selected");
  document.text(`Gift card design: ${quotation.personalisation.gift_card_template}`);
  if (quotation.personalisation.gift_card_message) {
    document.text(`Gift card message: ${quotation.personalisation.gift_card_message}`);
  }
  document.moveDown(0.8);

  document.fillColor("#6f2839").fontSize(13).text("Itemised product estimate");
  const tableX = 48;
  const tableWidth = document.page.width - 96;
  const headerY = document.y + 7;
  const rowHeight = 38;
  const columns = {
    product: tableX,
    unit: tableX + 235,
    perHamper: tableX + 315,
    total: tableX + 370,
    subtotal: tableX + 425,
  };
  const columnWidths = { product: 228, unit: 77, perHamper: 52, total: 52, subtotal: 80 };
  document.rect(tableX, headerY, tableWidth, 22).fill("#f3ece1");
  document.fillColor("#4c3933").fontSize(8);
  document.text("Product", columns.product + 5, headerY + 6, { width: columnWidths.product - 8 });
  document.text("Unit price", columns.unit, headerY + 6, { width: columnWidths.unit });
  document.text("Qty / gift", columns.perHamper, headerY + 6, { width: columnWidths.perHamper });
  document.text("Total qty", columns.total, headerY + 6, { width: columnWidths.total });
  document.text("Subtotal", columns.subtotal, headerY + 6, { width: columnWidths.subtotal });

  let rowY = headerY + 22;
  for (const product of quotation.products) {
    if (rowY + rowHeight > document.page.height - 70) {
      document.addPage();
      rowY = document.page.margins.top;
    }
    document.fillColor("#4c3933").fontSize(8);
    document.text(`${product.product_id} · ${product.product_name}`, columns.product + 5, rowY + 6, {
      width: columnWidths.product - 8,
      height: rowHeight - 8,
    });
    document.text(formatCurrency(product.unit_price_inr), columns.unit, rowY + 6, { width: columnWidths.unit });
    document.text(String(product.quantity_per_hamper), columns.perHamper, rowY + 6, { width: columnWidths.perHamper });
    document.text(String(product.total_quantity), columns.total, rowY + 6, { width: columnWidths.total });
    document.text(formatCurrency(product.subtotal_inr), columns.subtotal, rowY + 6, { width: columnWidths.subtotal });
    document.moveTo(tableX, rowY + rowHeight).lineTo(tableX + tableWidth, rowY + rowHeight)
      .strokeColor("#e7ded2").stroke();
    rowY += rowHeight;
  }

  if (rowY + 150 > document.page.height - 48) {
    document.addPage();
    rowY = document.page.margins.top;
  }
  document.y = rowY + 14;
  document.fillColor("#4c3933").fontSize(10);
  document.text(`Product subtotal per hamper: ${formatCurrency(quotation.pricing.product_subtotal_per_hamper_inr)}`);
  document.text(`Product subtotal for ${quotation.recipient_count} recipients: ${formatCurrency(quotation.pricing.product_subtotal_inr)}`);
  document.fontSize(9).text("Packaging, customisation, delivery and bulk discounts: pending confirmation.");
  document.text("GST applicability and tax treatment: pending verification; no tax is included.");
  document.moveDown(0.4);
  document.fillColor("#6f2839").fontSize(12).text(
    `Known product estimate: ${formatCurrency(quotation.pricing.estimated_total_inr)}`
  );
  document.fillColor("#4c3933").fontSize(10).text(
    `Known product estimate per recipient: ${formatCurrency(quotation.pricing.estimated_per_recipient_inr)}`
  );
  document.moveDown(0.8);
  document.fillColor("#6a6259").fontSize(8).text(
    "This is an estimate based on listed catalogue prices, not a tax invoice or confirmed bulk quotation. " +
    "Final pricing, stock, packaging, customisation, delivery, tax, and applicable terms require confirmation."
  );
  document.end();
  await completed;
}

export async function createQuotation(req: Request, res: Response, next: NextFunction) {
  let generatedFile: string | undefined;
  let createdQuotationId: Types.ObjectId | undefined;
  try {
    const data = QuotationSchema.parse(req.body);
    if (!Types.ObjectId.isValid(data.hamper_id)) {
      res.status(400).json({ error: "Invalid hamper_id" });
      return;
    }
    const hamper = await Hamper.findOne({
      _id: data.hamper_id,
      user_id: req.user?.id,
    }).select("+personalisation.company_logo_data_url");
    if (!hamper) {
      res.status(404).json({ error: "Hamper not found" });
      return;
    }
    if (hamper.selected_products.length === 0) {
      res.status(409).json({ error: "Add at least one product before requesting a quotation" });
      return;
    }
    if (
      data.company_details.recipient_count !== hamper.recipient_count ||
      data.company_details.occasion !== hamper.occasion
    ) {
      res.status(400).json({ error: "Occasion and recipient count must match the saved hamper" });
      return;
    }

    const catalogueProducts = await getCatalogueProducts();
    const productsById = new Map(
      catalogueProducts.map((product) => [String(product.product_id ?? "").toUpperCase(), product])
    );
    const quantityById = new Map(
      (hamper.product_quantities ?? []).map((item) => [item.product_id.toUpperCase(), item.quantity_per_hamper])
    );
    const products: IQuotation["products"] = [];
    for (const productId of hamper.selected_products) {
      const product = productsById.get(productId.toUpperCase());
      if (!product) {
        res.status(422).json({ error: "One or more selected products are no longer in the catalogue" });
        return;
      }
      const unitPrice = Number(product.listed_sale_price_inr);
      if (!Number.isFinite(unitPrice) || unitPrice < 0) {
        res.status(422).json({ error: "A selected product does not have a valid catalogue price" });
        return;
      }
      const quantity = quantityById.get(productId.toUpperCase()) ?? 1;
      const subtotalPerHamper = roundCurrency(unitPrice * quantity);
      products.push({
        product_id: String(product.product_id),
        product_name: String(product.product_name ?? product.product_id),
        category: String(product.category ?? ""),
        unit_price_inr: unitPrice,
        quantity_per_hamper: quantity,
        total_quantity: quantity * hamper.recipient_count,
        subtotal_per_hamper_inr: subtotalPerHamper,
        subtotal_inr: roundCurrency(subtotalPerHamper * hamper.recipient_count),
      });
    }

    const perHamperSubtotal = roundCurrency(
      products.reduce((sum, product) => sum + product.subtotal_per_hamper_inr, 0)
    );
    const productSubtotal = roundCurrency(
      products.reduce((sum, product) => sum + product.subtotal_inr, 0)
    );
    const quoteIdSuffix = randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();
    const quotationReference = `VQ-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${quoteIdSuffix}`;
    await fs.promises.mkdir(quotationsDirectory, { recursive: true });
    const fileName = `quotation_${randomUUID()}.pdf`;
    generatedFile = path.join(quotationsDirectory, fileName);

    const quotation = await Quotation.create({
      user_id: req.user?.id,
      hamper_id: hamper._id,
      quotation_reference: quotationReference,
      status: "draft",
      hamper_name: hamper.name,
      occasion: hamper.occasion,
      recipient_type: hamper.recipient_type,
      recipient_count: hamper.recipient_count,
      budget_per_person_inr: hamper.budget_per_person_inr,
      company_details: data.company_details,
      products,
      product_positions: hamper.product_positions ?? [],
      personalisation: {
        company_name: hamper.personalisation?.company_name ?? "",
        company_logo_data_url: hamper.personalisation?.company_logo_data_url ?? null,
        ribbon_enabled: hamper.personalisation?.ribbon_enabled ?? false,
        ribbon_colour: hamper.personalisation?.ribbon_colour ?? "champagne",
        ribbon_style: hamper.personalisation?.ribbon_style ?? "classic",
        gift_card_template: hamper.personalisation?.gift_card_template ?? "ivory",
        gift_card_message: hamper.personalisation?.gift_card_message ?? "",
        gift_card_font: hamper.personalisation?.gift_card_font ?? "serif",
        gift_card_alignment: hamper.personalisation?.gift_card_alignment ?? "center",
      },
      pricing: {
        currency: "INR",
        price_basis: "catalogue_listed_prices_only",
        product_subtotal_per_hamper_inr: perHamperSubtotal,
        product_subtotal_inr: productSubtotal,
        packaging_charge_inr: null,
        customisation_charge_inr: null,
        delivery_charge_inr: null,
        bulk_discount_inr: null,
        gst_rate_percent: null,
        gst_amount_inr: null,
        estimated_total_inr: productSubtotal,
        estimated_per_recipient_inr: roundCurrency(productSubtotal / hamper.recipient_count),
        estimate_status: "pending_confirmation",
      },
      pdf_path: `quotations/${fileName}`,
      price_note: priceNote,
      total_order_price_inr: productSubtotal,
    });
    createdQuotationId = quotation._id;

    await createQuotationPdf(generatedFile, quotation);

    res.status(201).json({
      quotation,
      download_url: `/api/v1/quotations/${quotation.id}`,
    });
  } catch (error) {
    if (createdQuotationId) {
      await Quotation.deleteOne({ _id: createdQuotationId, user_id: req.user?.id }).catch(() => {
        console.error("Failed to remove a partial quotation record.");
      });
    }
    if (generatedFile) {
      await fs.promises.unlink(generatedFile).catch(() => {
        console.error("Failed to remove a partial quotation PDF.");
      });
    }
    next(error);
  }
}

export async function listQuotations(req: Request, res: Response, next: NextFunction) {
  try {
    const quotations = await Quotation.find({ user_id: req.user?.id })
      .sort({ generated_at: -1 })
      .select("-personalisation.company_logo_data_url");
    res.json({ quotations });
  } catch (error) {
    next(error);
  }
}

export async function getQuotation(req: Request, res: Response, next: NextFunction) {
  try {
    const quotationId = String(req.params.id);
    if (!Types.ObjectId.isValid(quotationId)) {
      res.status(400).json({ error: "Invalid quotation id" });
      return;
    }
    const quotation = await Quotation.findOne({
      _id: quotationId,
      user_id: req.user?.id,
    }).select("-personalisation.company_logo_data_url");
    if (!quotation) {
      res.status(404).json({ error: "Quotation not found" });
      return;
    }
    res.json({ quotation });
  } catch (error) {
    next(error);
  }
}

export async function acceptQuotation(req: Request, res: Response, next: NextFunction) {
  try {
    const quotationId = String(req.params.id);
    if (!Types.ObjectId.isValid(quotationId)) {
      res.status(400).json({ error: "Invalid quotation id" });
      return;
    }
    const quotation = await Quotation.findOne({
      _id: quotationId,
      user_id: req.user?.id,
    });
    if (!quotation) {
      res.status(404).json({ error: "Quotation not found" });
      return;
    }
    if (quotation.status === "accepted") {
      res.json({ quotation, duplicate: true });
      return;
    }
    if (quotation.status !== "sent" || !quotation.final_terms) {
      res.status(409).json({ error: "Only a quotation with confirmed terms can be accepted." });
      return;
    }
    quotation.status = "accepted";
    quotation.accepted_at = new Date();
    quotation.accepted_by = new Types.ObjectId(req.user!.id);
    await quotation.save();
    res.json({ quotation, duplicate: false });
  } catch (error) {
    next(error);
  }
}

export async function downloadQuotation(req: Request, res: Response, next: NextFunction) {
  try {
    const quotationId = String(req.params.id);
    if (!Types.ObjectId.isValid(quotationId)) {
      res.status(400).json({ error: "Invalid quotation id" });
      return;
    }
    const quotation = await Quotation.findOne({
      _id: quotationId,
      user_id: req.user?.id,
    });
    if (!quotation) {
      res.status(404).json({ error: "Quotation not found" });
      return;
    }
    const pdfPath = quotation.final_pdf_path ?? quotation.pdf_path;
    const absPath = path.resolve(assetsDirectory, pdfPath);
    if (!absPath.startsWith(`${quotationsDirectory}${path.sep}`)) {
      res.status(400).json({ error: "Invalid quotation file path" });
      return;
    }
    await fs.promises.access(absPath);
    res.download(absPath, `${quotation.quotation_reference}.pdf`);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      res.status(404).json({ error: "Quotation PDF not found" });
      return;
    }
    next(error);
  }
}
