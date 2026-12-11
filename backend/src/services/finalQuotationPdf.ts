import fs from "fs";
import PDFDocument from "pdfkit";
import { pipeline } from "stream/promises";
import { IQuotation } from "../models/Quotation";

function money(value: number): string {
  return `INR ${value.toFixed(2)}`;
}

export async function createFinalQuotationPdf(filePath: string, quotation: IQuotation): Promise<void> {
  const terms = quotation.final_terms;
  if (!terms) throw new Error("Confirmed quotation terms are required to generate the final PDF.");
  const document = new PDFDocument({ margin: 48, size: "A4" });
  const completed = pipeline(document, fs.createWriteStream(filePath));
  const company = quotation.company_details;

  document.fillColor("#6f2839").fontSize(21).text("VELORA", { characterSpacing: 3 });
  document.fillColor("#4c3933").fontSize(11).text("Corporate gifting · Confirmed quotation");
  document.moveDown(0.7);
  document.fontSize(10).text(`Reference: ${quotation.quotation_reference}`);
  document.text(`Issue date: ${new Date().toISOString().slice(0, 10)}`);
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

  document.fillColor("#6f2839").fontSize(13).text("Confirmed products");
  const tableX = 48;
  const tableWidth = document.page.width - 96;
  const headerY = document.y + 7;
  const rowHeight = 34;
  const columns = { product: tableX + 5, unit: tableX + 245, quantity: tableX + 335, subtotal: tableX + 415 };
  document.rect(tableX, headerY, tableWidth, 22).fill("#f3ece1");
  document.fillColor("#4c3933").fontSize(8);
  document.text("Product", columns.product, headerY + 6, { width: 230 });
  document.text("Unit price", columns.unit, headerY + 6, { width: 82 });
  document.text("Total qty", columns.quantity, headerY + 6, { width: 74 });
  document.text("Subtotal", columns.subtotal, headerY + 6, { width: 85 });

  let rowY = headerY + 22;
  const prices = new Map(terms.products.map((item) => [item.product_id, item.unit_price_inr]));
  for (const product of quotation.products) {
    if (rowY + rowHeight > document.page.height - 70) {
      document.addPage();
      rowY = document.page.margins.top;
    }
    const unitPrice = prices.get(product.product_id);
    if (unitPrice === undefined) throw new Error(`Confirmed price missing for ${product.product_id}.`);
    const subtotal = unitPrice * product.total_quantity;
    document.fillColor("#4c3933").fontSize(8);
    document.text(`${product.product_id} · ${product.product_name}`, columns.product, rowY + 6, { width: 230 });
    document.text(money(unitPrice), columns.unit, rowY + 6, { width: 82 });
    document.text(String(product.total_quantity), columns.quantity, rowY + 6, { width: 74 });
    document.text(money(subtotal), columns.subtotal, rowY + 6, { width: 85 });
    document.moveTo(tableX, rowY + rowHeight).lineTo(tableX + tableWidth, rowY + rowHeight)
      .strokeColor("#e7ded2").stroke();
    rowY += rowHeight;
  }

  if (rowY + 185 > document.page.height - 48) {
    document.addPage();
    rowY = document.page.margins.top;
  }
  document.y = rowY + 14;
  document.fillColor("#4c3933").fontSize(9);
  document.text(`Confirmed product subtotal: ${money(terms.product_subtotal_inr)}`);
  for (const [label, charge] of Object.entries(terms.charges)) {
    document.text(`${label.replace(/_/g, " ")}: ${charge.status === "not_applicable" ? "Not applicable" : money(charge.amount_inr ?? 0)}`);
  }
  document.text(`Bulk discount: ${money(terms.bulk_discount_inr)}`);
  document.text(`Pre-tax total: ${money(terms.pre_tax_total_inr)}`);
  const taxDescription = terms.gst.treatment === "not_applicable"
    ? "GST: not applicable"
    : `GST (${terms.gst.treatment}, ${terms.gst.rate_percent}%): ${money(terms.gst.amount_inr)}`;
  document.text(taxDescription);
  document.moveDown(0.3);
  document.fillColor("#6f2839").fontSize(13).text(`Confirmed total: ${money(terms.final_total_inr)}`);
  document.fillColor("#4c3933").fontSize(10).text(`Cost per recipient: ${money(terms.per_recipient_inr)}`);
  if (terms.terms_note) {
    document.moveDown(0.6);
    document.fillColor("#6f2839").fontSize(11).text("Terms and conditions");
    document.fillColor("#4c3933").fontSize(9).text(terms.terms_note);
  }
  document.moveDown(0.8);
  document.fillColor("#6a6259").fontSize(8).text(
    "This confirmed quotation reflects the recorded terms and prices at its issue date. It is not a tax invoice."
  );
  document.end();
  await completed;
}
