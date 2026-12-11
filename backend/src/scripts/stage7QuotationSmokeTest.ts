import assert from "node:assert/strict";
import { randomUUID } from "crypto";
import dotenv from "dotenv";
import fs from "fs";
import mongoose from "mongoose";
import path from "path";
import request from "supertest";
import { createApp } from "../app";
import { connectDB, disconnectDB } from "../config/db";
import { Enquiry } from "../models/Enquiry";
import { Hamper } from "../models/Hamper";
import { Quotation } from "../models/Quotation";
import { User } from "../models/User";
import { getCatalogueProducts } from "../services/catalogue";

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const verificationId = randomUUID();
const accountNames = [
  `Stage 7 Quote Verification A ${verificationId}`,
  `Stage 7 Quote Verification B ${verificationId}`,
];
const accountEmails = [
  `velora-stage7-a-${verificationId}@example.test`,
  `velora-stage7-b-${verificationId}@example.test`,
];
const logoDataUrl =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/bXcAAAAASUVORK5CYII=";
const assetsDirectory = path.resolve(__dirname, "../../../Velora_Project_Assets/Velora_Project_Assets");
const quotationsDirectory = path.join(assetsDirectory, "quotations");

function hamperPayload(name: string, products: string[]) {
  return {
    name,
    occasion: "Stage 7 bulk gifting verification",
    recipient_type: "Employees",
    recipient_count: 2,
    budget_per_person_inr: 9000,
    sustainability_priority: 3,
    preferred_categories: [],
    preferred_materials: [],
    selected_products: products,
    product_quantities: products.map((product_id, index) => ({
      product_id,
      quantity_per_hamper: index + 2,
    })),
    product_positions: products.map((product_id, index) => ({
      product_id,
      pos_x: index === 0 ? 0.39 : 0.67,
      pos_y: index === 0 ? 0.56 : 0.68,
      layer: index + 2,
      manual_position: true,
    })),
    personalisation: {
      company_name: "Stage 7 Test Company",
      company_logo_data_url: logoDataUrl,
      ribbon_enabled: true,
      ribbon_colour: "burgundy" as const,
      ribbon_style: "double" as const,
      gift_card_template: "champagne" as const,
      gift_card_message: "Thank you for your work.",
      gift_card_font: "serif" as const,
      gift_card_alignment: "center" as const,
    },
    status: "draft" as const,
  };
}

function companyDetails(recipientCount: number) {
  return {
    legal_name: "Stage 7 Verification Company Private Limited",
    contact_person: "Verification Contact",
    email: "gifting@example.test",
    phone: "+91 98765 43210",
    billing_address: "10 Verification Road, Bengaluru",
    delivery_address: "20 Gifting Avenue, Bengaluru",
    gstin: "",
    occasion: "Stage 7 bulk gifting verification",
    required_delivery_date: new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10),
    recipient_count: recipientCount,
  };
}

async function registerCustomer(app: ReturnType<typeof createApp>, index: number) {
  const response = await request(app).post("/api/v1/auth/register").send({
    name: accountNames[index],
    email: accountEmails[index],
    password: `Stage7-${verificationId}-${index}`,
  });
  assert.equal(response.status, 201, `Disposable customer ${index + 1} registration should succeed.`);
  return {
    token: response.body.token as string,
    id: response.body.user.id as string,
  };
}

async function createSavedHamper(
  app: ReturnType<typeof createApp>,
  token: string,
  name: string,
  products: string[]
): Promise<string> {
  const response = await request(app)
    .post("/api/v1/hampers")
    .set("Authorization", `Bearer ${token}`)
    .send(hamperPayload(name, products));
  assert.equal(response.status, 201, "Disposable customer hamper creation should succeed.");
  return String(response.body.id);
}

async function createQuote(
  app: ReturnType<typeof createApp>,
  token: string,
  hamperId: string
) {
  return request(app)
    .post("/api/v1/quotations")
    .set("Authorization", `Bearer ${token}`)
    .send({ hamper_id: hamperId, company_details: companyDetails(2) });
}

async function cleanupTestData(): Promise<void> {
  const users = await User.find({
    email: { $in: accountEmails },
    name: { $in: accountNames },
  }).select("_id").lean();
  const userIds = users.map((user) => user._id);
  if (userIds.length > 0) {
    const quotes = await Quotation.find({ user_id: { $in: userIds } }).select("pdf_path").lean();
    for (const quote of quotes) {
      const filePath = path.resolve(assetsDirectory, quote.pdf_path);
      if (!filePath.startsWith(`${quotationsDirectory}${path.sep}`)) {
        throw new Error("Refusing to remove a verification PDF outside the quotation directory.");
      }
      await fs.promises.unlink(filePath).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== "ENOENT") throw error;
      });
    }
    await Enquiry.deleteMany({ user_id: { $in: userIds } });
    await Quotation.deleteMany({ user_id: { $in: userIds } });
    await Hamper.deleteMany({ user_id: { $in: userIds } });
    await User.deleteMany({
      _id: { $in: userIds },
      email: { $in: accountEmails },
      name: { $in: accountNames },
    });
    assert.equal(await Enquiry.countDocuments({ user_id: { $in: userIds } }), 0);
    assert.equal(await Quotation.countDocuments({ user_id: { $in: userIds } }), 0);
    assert.equal(await Hamper.countDocuments({ user_id: { $in: userIds } }), 0);
    assert.equal(await User.countDocuments({ _id: { $in: userIds } }), 0);
  }
}

async function run(): Promise<void> {
  await connectDB();
  const app = createApp();
  try {
    const products = (await getCatalogueProducts())
      .filter((product: Record<string, unknown>) =>
        /^KOT\d{3}$/.test(String(product.product_id)) &&
        Number.isFinite(Number(product.listed_sale_price_inr)) &&
        Number(product.listed_sale_price_inr) >= 0
      )
      .map((product: Record<string, unknown>) => ({
        id: String(product.product_id),
        name: String(product.product_name ?? product.product_id),
        price: Number(product.listed_sale_price_inr),
      }));
    assert.ok(products.length >= 2, "Two live catalogue products with listed prices are required.");

    const customerA = await registerCustomer(app, 0);
    const customerB = await registerCustomer(app, 1);
    const hamperA = await createSavedHamper(app, customerA.token, `Stage 7 ${verificationId} A`, [
      products[0].id,
      products[1].id,
    ]);
    const hamperB = await createSavedHamper(app, customerB.token, `Stage 7 ${verificationId} B`, [
      products[1].id,
    ]);

    const quoteAResponse = await createQuote(app, customerA.token, hamperA);
    assert.equal(quoteAResponse.status, 201, "Customer A must create an authenticated quotation.");
    const quoteAId = String(quoteAResponse.body.quotation._id);
    const quoteAReference = String(quoteAResponse.body.quotation.quotation_reference);

    const storedA = await Quotation.findById(new mongoose.Types.ObjectId(quoteAId))
      .select("+personalisation.company_logo_data_url")
      .lean();
    assert.ok(storedA, "Quotation snapshot must be present in MongoDB.");
    assert.equal(String(storedA.user_id), customerA.id);
    assert.equal(storedA.quotation_reference, quoteAReference);
    assert.equal(storedA.products.length, 2);
    assert.equal(storedA.products[0].quantity_per_hamper, 2);
    assert.equal(storedA.products[0].total_quantity, 4);
    assert.equal(storedA.product_positions[0].pos_x, 0.39);
    assert.equal(storedA.personalisation.company_name, "Stage 7 Test Company");
    assert.equal(storedA.personalisation.company_logo_data_url, logoDataUrl);
    assert.equal(storedA.personalisation.ribbon_colour, "burgundy");
    assert.equal(storedA.personalisation.gift_card_template, "champagne");
    assert.equal(storedA.personalisation.gift_card_message, "Thank you for your work.");
    assert.equal(storedA.pricing.packaging_charge_inr, null);
    assert.equal(storedA.pricing.customisation_charge_inr, null);
    assert.equal(storedA.pricing.delivery_charge_inr, null);
    assert.equal(storedA.pricing.bulk_discount_inr, null);
    assert.equal(storedA.pricing.gst_rate_percent, null);
    assert.equal(storedA.pricing.gst_amount_inr, null);
    const expectedPerHamper = Math.round(
      (products[0].price * 2 + products[1].price * 3 + Number.EPSILON) * 100
    ) / 100;
    assert.equal(storedA.pricing.product_subtotal_per_hamper_inr, expectedPerHamper);
    assert.equal(storedA.pricing.product_subtotal_inr, expectedPerHamper * 2);
    assert.equal(storedA.total_order_price_inr, storedA.pricing.estimated_total_inr);

    const detailsA = await request(app)
      .get(`/api/v1/quotations/${quoteAId}/details`)
      .set("Authorization", `Bearer ${customerA.token}`);
    assert.equal(detailsA.status, 200);
    assert.equal(detailsA.body.quotation.quotation_reference, quoteAReference);
    assert.equal(detailsA.body.quotation.personalisation.company_logo_data_url, undefined);
    const pdfDownload = await request(app)
      .get(`/api/v1/quotations/${quoteAId}`)
      .set("Authorization", `Bearer ${customerA.token}`);
    assert.equal(pdfDownload.status, 200);
    assert.match(pdfDownload.headers["content-type"], /application\/pdf/);
    const pdfPath = path.resolve(assetsDirectory, storedA.pdf_path);
    assert.ok(pdfPath.startsWith(`${quotationsDirectory}${path.sep}`));
    const pdfBytes = await fs.promises.readFile(pdfPath);
    assert.equal(pdfBytes.subarray(0, 5).toString("ascii"), "%PDF-");

    const unauthenticated = await Promise.all([
      request(app).post("/api/v1/quotations").send({}),
      request(app).get("/api/v1/quotations"),
      request(app).get(`/api/v1/quotations/${quoteAId}/details`),
      request(app).get(`/api/v1/quotations/${quoteAId}`),
      request(app).post("/api/v1/enquiries").send({ quotation_id: quoteAId }),
      request(app).get("/api/v1/enquiries"),
    ]);
    assert.deepEqual(unauthenticated.map((response) => response.status), [401, 401, 401, 401, 401, 401]);

    const quoteBResponse = await createQuote(app, customerB.token, hamperB);
    assert.equal(quoteBResponse.status, 201, "Customer B must create an authenticated quotation.");
    const quoteBId = String(quoteBResponse.body.quotation._id);
    assert.notEqual(quoteBResponse.body.quotation.quotation_reference, quoteAReference);
    const storedB = await Quotation.findById(new mongoose.Types.ObjectId(quoteBId)).lean();
    assert.ok(storedB, "Customer B's quotation must be present in MongoDB.");
    assert.equal(String(storedB.user_id), customerB.id);
    assert.equal(storedB.products.length, 1);
    assert.equal(storedB.pricing.product_subtotal_inr, storedB.products[0].subtotal_inr);
    const detailsB = await request(app)
      .get(`/api/v1/quotations/${quoteBId}/details`)
      .set("Authorization", `Bearer ${customerB.token}`);
    assert.equal(detailsB.status, 200);
    const pdfDownloadB = await request(app)
      .get(`/api/v1/quotations/${quoteBId}`)
      .set("Authorization", `Bearer ${customerB.token}`);
    assert.equal(pdfDownloadB.status, 200);
    assert.match(pdfDownloadB.headers["content-type"], /application\/pdf/);
    const pdfPathB = path.resolve(assetsDirectory, storedB.pdf_path);
    assert.ok(pdfPathB.startsWith(`${quotationsDirectory}${path.sep}`));
    assert.equal((await fs.promises.readFile(pdfPathB)).subarray(0, 5).toString("ascii"), "%PDF-");
    const crossCustomerA = await Promise.all([
      request(app).get(`/api/v1/quotations/${quoteAId}/details`).set("Authorization", `Bearer ${customerB.token}`),
      request(app).get(`/api/v1/quotations/${quoteAId}`).set("Authorization", `Bearer ${customerB.token}`),
      request(app).put(`/api/v1/quotations/${quoteAId}`).set("Authorization", `Bearer ${customerB.token}`)
        .send({ total_order_price_inr: 0 }),
      request(app).delete(`/api/v1/quotations/${quoteAId}`).set("Authorization", `Bearer ${customerB.token}`),
    ]);
    const crossCustomerB = await Promise.all([
      request(app).get(`/api/v1/quotations/${quoteBId}/details`).set("Authorization", `Bearer ${customerA.token}`),
      request(app).get(`/api/v1/quotations/${quoteBId}`).set("Authorization", `Bearer ${customerA.token}`),
    ]);
    assert.deepEqual(crossCustomerA.map((response) => response.status), [404, 404, 404, 404]);
    assert.deepEqual(crossCustomerB.map((response) => response.status), [404, 404]);
    const crossCustomerEnquiry = await Promise.all([
      request(app).post("/api/v1/enquiries").set("Authorization", `Bearer ${customerB.token}`)
        .send({ quotation_id: quoteAId }),
      request(app).post("/api/v1/enquiries").set("Authorization", `Bearer ${customerA.token}`)
        .send({ quotation_id: quoteBId }),
    ]);
    assert.deepEqual(crossCustomerEnquiry.map((response) => response.status), [404, 404]);

    const hamperChange = await request(app)
      .put(`/api/v1/hampers/${hamperA}`)
      .set("Authorization", `Bearer ${customerA.token}`)
      .send({
        ...hamperPayload("Changed after quote", [products[1].id]),
        product_quantities: [{ product_id: products[1].id, quantity_per_hamper: 6 }],
        product_positions: [{ product_id: products[1].id, pos_x: 0.75, pos_y: 0.64, layer: 4, manual_position: true }],
      });
    assert.equal(hamperChange.status, 200);
    const unchangedQuote = await Quotation.findById(quoteAId).lean();
    assert.ok(unchangedQuote);
    assert.equal(unchangedQuote.products.length, 2);
    assert.equal(unchangedQuote.products[0].quantity_per_hamper, 2);
    assert.equal(unchangedQuote.product_positions[0].pos_x, 0.39);
    assert.equal(unchangedQuote.pricing.product_subtotal_inr, storedA.pricing.product_subtotal_inr);

    const enquiryResponse = await request(app)
      .post("/api/v1/enquiries")
      .set("Authorization", `Bearer ${customerA.token}`)
      .send({ quotation_id: quoteAId });
    assert.equal(enquiryResponse.status, 201);
    assert.equal(enquiryResponse.body.enquiry.status, "pending_review");
    const enquiryId = String(enquiryResponse.body.enquiry._id);
    const duplicateResponse = await request(app)
      .post("/api/v1/enquiries")
      .set("Authorization", `Bearer ${customerA.token}`)
      .send({ quotation_id: quoteAId });
    assert.equal(duplicateResponse.status, 200);
    assert.equal(duplicateResponse.body.duplicate, true);
    assert.equal(String(duplicateResponse.body.enquiry._id), enquiryId);
    assert.equal(await Enquiry.countDocuments({ user_id: customerA.id, quotation_id: quoteAId }), 1);
    const pendingQuote = await Quotation.findById(quoteAId).lean();
    assert.equal(pendingQuote?.status, "pending_review");
    assert.equal(String(pendingQuote?.enquiry_id), enquiryId);

    const listA = await request(app).get("/api/v1/quotations").set("Authorization", `Bearer ${customerA.token}`);
    const listB = await request(app).get("/api/v1/quotations").set("Authorization", `Bearer ${customerB.token}`);
    const enquiryListA = await request(app).get("/api/v1/enquiries").set("Authorization", `Bearer ${customerA.token}`);
    const enquiryListB = await request(app).get("/api/v1/enquiries").set("Authorization", `Bearer ${customerB.token}`);
    assert.deepEqual(listA.body.quotations.map((quote: { _id: string }) => quote._id), [quoteAId]);
    assert.deepEqual(listB.body.quotations.map((quote: { _id: string }) => quote._id), [quoteBId]);
    assert.deepEqual(enquiryListA.body.enquiries.map((item: { _id: string }) => item._id), [enquiryId]);
    assert.deepEqual(enquiryListB.body.enquiries, []);
    assert.equal((await request(app).get(`/api/v1/enquiries/${enquiryId}`)
      .set("Authorization", `Bearer ${customerB.token}`)).status, 404);

    console.info("Live Atlas Stage 7 verification passed.");
    console.info("Two disposable customers created and retrieved owned quotation snapshots and downloaded generated PDFs.");
    console.info("Fresh MongoDB reads matched live catalogue prices, quantities, positions, branding, logo, ribbon, and gift card.");
    console.info("Unconfirmed packaging/customisation/delivery/discount/tax fields remained pending and were excluded.");
    console.info("Unauthenticated and cross-customer quotation/enquiry access was denied; quotation figures remained immutable.");
    console.info("Enquiry submission persisted as Pending Review and a repeated submit returned the existing enquiry.");
  } finally {
    try {
      await cleanupTestData();
      console.info("Only the Stage 7 verification records, PDFs, and disposable accounts were removed.");
    } finally {
      await disconnectDB();
    }
  }
}

run().catch((error: unknown) => {
  const reason = error instanceof Error ? error.message : "unknown error";
  console.error(`Live Stage 7 quotation verification failed: ${reason}`);
  process.exitCode = 1;
});
