import assert from "node:assert/strict";
import { randomUUID } from "crypto";
import dotenv from "dotenv";
import fs from "fs";
import mongoose from "mongoose";
import path from "path";
import request from "supertest";
import { createApp } from "../app";
import { connectDB, disconnectDB } from "../config/db";
import { AdminNote } from "../models/AdminNote";
import { AuditEvent } from "../models/AuditEvent";
import { Enquiry } from "../models/Enquiry";
import { Feedback } from "../models/Feedback";
import { Hamper } from "../models/Hamper";
import { InventoryAdjustment } from "../models/InventoryAdjustment";
import { Order } from "../models/Order";
import { Product } from "../models/Product";
import { Quotation } from "../models/Quotation";
import { Supplier } from "../models/Supplier";
import { SupplierPricing } from "../models/SupplierPricing";
import { User } from "../models/User";

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const verificationId = randomUUID();
const adminEmail = `velora-stage9-admin-${verificationId}@example.test`;
const customerEmails = [
  `velora-stage9-customer-a-${verificationId}@example.test`,
  `velora-stage9-customer-b-${verificationId}@example.test`,
];
const supplierName = `Stage 9 disposable supplier ${verificationId}`;
const logoDataUrl =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/bXcAAAAASUVORK5CYII=";
const assetsDirectory = path.resolve(__dirname, "../../../Velora_Project_Assets/Velora_Project_Assets");
const quotationsDirectory = path.join(assetsDirectory, "quotations");
const imagesDirectory = process.env.PRODUCT_IMAGES_DIR ??
  path.resolve(__dirname, "../../../Velora_Project_Assets/Velora_Project_Assets/product_images");

async function findDisposableProductId(): Promise<string> {
  for (let number = 900; number <= 999; number += 1) {
    const productId = `KOT${number}`;
    if (!(await Product.exists({ product_id: productId }))) return productId;
  }
  throw new Error("No unused disposable KOT product ID is available.");
}

async function registerCustomer(app: ReturnType<typeof createApp>, index: number, attemptedRole?: string) {
  const response = await request(app).post("/api/v1/auth/register").send({
    name: `Stage 9 disposable customer ${index + 1} ${verificationId}`,
    email: customerEmails[index],
    password: `Stage9-${verificationId}-${index}`,
    ...(attemptedRole ? { role: attemptedRole } : {}),
  });
  assert.equal(response.status, 201);
  assert.equal(response.body.user.role, "customer", "Public registration must not create administrators.");
  assert.equal("password" in response.body.user, false);
  return { id: String(response.body.user.id), token: String(response.body.token) };
}

async function cleanupTestData(): Promise<void> {
  const users = await User.find({ email: { $in: [adminEmail, ...customerEmails] } }).select("_id").lean();
  const userIds = users.map((user) => user._id);
  const hamperRecords = await Hamper.find({ user_id: { $in: userIds } }).select("_id").lean();
  const quotationRecords = await Quotation.find({ user_id: { $in: userIds } })
    .select("pdf_path final_pdf_path")
    .lean();
  const orderRecords = await Order.find({ user_id: { $in: userIds } }).select("_id").lean();
  const enquiryRecords = await Enquiry.find({ user_id: { $in: userIds } }).select("_id").lean();
  const feedbackRecords = await Feedback.find({ user_id: { $in: userIds } }).select("_id").lean();
  const createdProducts = await Product.find({ created_by: { $in: userIds } }).select("_id image_filename").lean();
  const productIds = createdProducts.map((item) => item._id);
  const productExternalIds = createdProducts.length
    ? (await Product.find({ _id: { $in: productIds } }).distinct("product_id"))
    : [];
  const hamperIds = hamperRecords.map((item) => item._id);
  const quoteIds = quotationRecords.map((item) => item._id);
  const orderIds = orderRecords.map((item) => item._id);
  const enquiryIds = enquiryRecords.map((item) => item._id);
  const feedbackIds = feedbackRecords.map((item) => item._id);

  for (const quote of quotationRecords) {
    for (const relativePath of [quote.pdf_path, quote.final_pdf_path].filter(Boolean) as string[]) {
      const filePath = path.resolve(assetsDirectory, relativePath);
      if (!filePath.startsWith(`${quotationsDirectory}${path.sep}`)) {
        throw new Error("Refusing to remove a verification PDF outside the quotation directory.");
      }
      await fs.promises.unlink(filePath).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== "ENOENT") throw error;
      });
    }
  }
  for (const product of createdProducts) {
    if (!product.image_filename) continue;
    const imagePath = path.resolve(imagesDirectory, product.image_filename);
    if (!imagePath.startsWith(`${path.resolve(imagesDirectory)}${path.sep}`)) {
      throw new Error("Refusing to remove a verification image outside the product image directory.");
    }
    await fs.promises.unlink(imagePath).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error;
    });
  }
  await Promise.all([
    AdminNote.deleteMany({ entity_id: { $in: [...userIds, ...quoteIds, ...enquiryIds, ...orderIds, ...feedbackIds] } }),
    AuditEvent.deleteMany({ admin_id: { $in: userIds } }),
    InventoryAdjustment.deleteMany({ product_id: { $in: productExternalIds } }),
    SupplierPricing.deleteMany({ supplier_id: { $in: await Supplier.find({ name: supplierName }).distinct("_id") } }),
    Enquiry.deleteMany({ _id: { $in: enquiryIds } }),
    Feedback.deleteMany({ _id: { $in: feedbackIds } }),
    Order.deleteMany({ _id: { $in: orderIds } }),
    Quotation.deleteMany({ _id: { $in: quoteIds } }),
    Hamper.deleteMany({ _id: { $in: hamperIds } }),
    Supplier.deleteMany({ name: supplierName }),
    Product.deleteMany({ _id: { $in: productIds } }),
  ]);
  if (userIds.length) {
    await User.deleteMany({ _id: { $in: userIds }, email: { $in: [adminEmail, ...customerEmails] } });
  }
  assert.equal(await User.countDocuments({ email: { $in: [adminEmail, ...customerEmails] } }), 0);
}

async function run(): Promise<void> {
  await connectDB();
  const app = createApp();
  try {
    const unauthenticated = await request(app).get("/api/v1/admin/overview");
    assert.equal(unauthenticated.status, 401);

    const adminPassword = `Stage9-Admin-${verificationId}`;
    const admin = await User.create({
      name: `Stage 9 disposable administrator ${verificationId}`,
      email: adminEmail,
      password: adminPassword,
      role: "admin",
    });
    const adminLogin = await request(app).post("/api/v1/auth/login").send({ email: adminEmail, password: adminPassword });
    assert.equal(adminLogin.status, 200);
    const adminToken = String(adminLogin.body.token);
    const authAdmin = { Authorization: `Bearer ${adminToken}` };
    const customerA = await registerCustomer(app, 0, "admin");
    const customerB = await registerCustomer(app, 1);
    const authA = { Authorization: `Bearer ${customerA.token}` };
    const authB = { Authorization: `Bearer ${customerB.token}` };

    const deniedAdminPage = await request(app).get("/api/v1/admin/products").set(authA);
    assert.equal(deniedAdminPage.status, 403, "A customer token must fail backend admin role checks.");
    const deniedCreation = await request(app).post("/api/v1/admin/products").set(authA).send({});
    assert.equal(deniedCreation.status, 403);

    const productId = await findDisposableProductId();
    const supplier = await request(app).post("/api/v1/admin/suppliers").set(authAdmin).send({
      name: supplierName,
      contact_person: "Test-only contact",
      email: `supplier-${verificationId}@example.test`,
    });
    assert.equal(supplier.status, 201);
    const supplierId = String(supplier.body.supplier._id);

    const productResponse = await request(app).post("/api/v1/admin/products").set(authAdmin).send({
      product_id: productId,
      product_name: `Stage 9 test product ${verificationId}`,
      category: "Verification",
      listed_sale_price_inr: 100,
      listed_regular_price_inr: 100,
      material_as_listed: "Verified test material",
      product_type: "Verification item",
      data_status: "test_only",
      image_data_url: logoDataUrl,
    });
    assert.equal(productResponse.status, 201);
    const product = await Product.findOne({ product_id: productId }).lean();
    assert.ok(product);
    assert.equal(product?.listed_sale_price_inr, 100);
    assert.equal(product?.inventory.available_quantity, null);
    const imagePath = path.resolve(imagesDirectory, product?.image_filename ?? "");
    assert.equal(fs.existsSync(imagePath), true, "Uploaded product image must be persisted.");

    const publicProduct = await request(app).get(`/api/v1/catalogue/${productId}`);
    assert.equal(publicProduct.status, 200);
    assert.equal(publicProduct.body.listed_sale_price_inr, 100);
    assert.equal("inventory" in publicProduct.body, false);
    assert.equal("created_by" in publicProduct.body, false);

    const supplierPrice = await request(app).post("/api/v1/admin/supplier-pricing").set(authAdmin).send({
      supplier_id: supplierId,
      product_id: productId,
      purchase_price_inr: 42,
      minimum_order_quantity: 10,
      status: "confirmed",
      bulk_tiers: [],
    });
    assert.equal(supplierPrice.status, 201);
    const publicList = await request(app).get("/api/v1/catalogue");
    assert.equal(JSON.stringify(publicList.body).includes("purchase_price_inr"), false);

    const inventorySet = await request(app).patch(`/api/v1/admin/products/${productId}/inventory`).set(authAdmin).send({
      mode: "set",
      quantity: 18,
      low_stock_threshold: 5,
      reason: "Disposable count from Stage 9 integration test.",
    });
    assert.equal(inventorySet.status, 200);
    const inventoryAdjust = await request(app).patch(`/api/v1/admin/products/${productId}/inventory`).set(authAdmin).send({
      mode: "adjust",
      quantity: -3,
      reason: "Disposable test adjustment.",
    });
    assert.equal(inventoryAdjust.status, 200);
    const updatedProduct = await Product.findOne({ product_id: productId }).lean();
    assert.equal(updatedProduct?.inventory.available_quantity, 15);
    assert.equal(updatedProduct?.inventory.low_stock_threshold, 5);
    assert.equal(await InventoryAdjustment.countDocuments({ product_id: productId }), 2);

    const hamperResponse = await request(app).post("/api/v1/hampers").set(authA).send({
      name: `Stage 9 disposable hamper ${verificationId}`,
      occasion: "Stage 9 business workflow verification",
      recipient_type: "Employees",
      recipient_count: 3,
      budget_per_person_inr: 5000,
      sustainability_priority: 3,
      preferred_categories: [],
      preferred_materials: [],
      selected_products: [productId],
      product_quantities: [{ product_id: productId, quantity_per_hamper: 2 }],
      product_positions: [{ product_id: productId, pos_x: 0.42, pos_y: 0.61, layer: 3, manual_position: true }],
      personalisation: {
        company_name: "Stage 9 disposable company",
        company_logo_data_url: logoDataUrl,
        ribbon_enabled: true,
        ribbon_colour: "burgundy",
        ribbon_style: "double",
        gift_card_template: "champagne",
        gift_card_message: "Thank you for your work.",
        gift_card_font: "serif",
        gift_card_alignment: "center",
      },
    });
    assert.equal(hamperResponse.status, 201);
    const hamperId = String(hamperResponse.body.id);
    const storedHamper = await Hamper.findById(hamperId).select("+personalisation.company_logo_data_url").lean();
    assert.equal(storedHamper?.product_positions?.[0].pos_x, 0.42);
    assert.equal(storedHamper?.personalisation?.company_logo_data_url, logoDataUrl);

    const quotationResponse = await request(app).post("/api/v1/quotations").set(authA).send({
      hamper_id: hamperId,
      company_details: {
        legal_name: "Stage 9 Disposable Company Limited",
        contact_person: "Stage 9 Test Contact",
        email: customerEmails[0],
        phone: "+91 98765 43210",
        billing_address: "10 Test Street, Bengaluru",
        delivery_address: "20 Test Avenue, Bengaluru",
        occasion: "Stage 9 business workflow verification",
        required_delivery_date: new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10),
        recipient_count: 3,
      },
    });
    assert.equal(quotationResponse.status, 201, JSON.stringify(quotationResponse.body));
    const quoteId = String(quotationResponse.body.quotation._id);
    const quoteReference = String(quotationResponse.body.quotation.quotation_reference);
    const enquiryResponse = await request(app).post("/api/v1/enquiries").set(authA).send({ quotation_id: quoteId });
    assert.equal(enquiryResponse.status, 201);
    const enquiryId = String(enquiryResponse.body.enquiry._id);

    const crossCustomerReads = await Promise.all([
      request(app).get(`/api/v1/quotations/${quoteId}/details`).set(authB),
      request(app).get(`/api/v1/quotations/${quoteId}`).set(authB),
      request(app).post(`/api/v1/quotations/${quoteId}/accept`).set(authB).send({}),
      request(app).get(`/api/v1/admin/customers/${customerA.id}`).set(authB),
    ]);
    assert.deepEqual(crossCustomerReads.map((response) => response.status), [404, 404, 404, 403]);
    const crossCustomerEnquiry = await request(app).get(`/api/v1/enquiries/${enquiryId}`).set(authB);
    assert.equal(crossCustomerEnquiry.status, 404);

    const prematureOrder = await request(app).post("/api/v1/admin/orders").set(authAdmin).send({ quotation_id: quoteId });
    assert.equal(prematureOrder.status, 409);

    const finalization = await request(app).post(`/api/v1/admin/quotations/${quoteId}/finalize`).set(authAdmin).send({
      products: [{ product_id: productId, unit_price_inr: 100 }],
      charges: {
        packaging: { status: "confirmed", amount_inr: 10 },
        customisation: { status: "confirmed", amount_inr: 20 },
        ribbon: { status: "confirmed", amount_inr: 5 },
        gift_card: { status: "confirmed", amount_inr: 5 },
        delivery: { status: "confirmed", amount_inr: 30 },
      },
      bulk_discount_inr: 20,
      gst: { treatment: "exclusive", rate_percent: 18 },
      terms_note: "Disposable verification terms.",
    });
    assert.equal(finalization.status, 200, JSON.stringify(finalization.body));
    assert.equal(finalization.body.quotation.final_terms.product_subtotal_inr, 600);
    assert.equal(finalization.body.quotation.final_terms.charges_subtotal_inr, 70);
    assert.equal(finalization.body.quotation.final_terms.pre_tax_total_inr, 650);
    assert.equal(finalization.body.quotation.final_terms.gst.amount_inr, 117);
    assert.equal(finalization.body.quotation.final_terms.final_total_inr, 767);
    assert.equal(finalization.body.quotation.final_terms.per_recipient_inr, 255.67);

    const immutableReissue = await request(app).post(`/api/v1/admin/quotations/${quoteId}/finalize`).set(authAdmin).send({
      products: [{ product_id: productId, unit_price_inr: 101 }],
      charges: {
        packaging: { status: "not_applicable", amount_inr: null },
        customisation: { status: "not_applicable", amount_inr: null },
        ribbon: { status: "not_applicable", amount_inr: null },
        gift_card: { status: "not_applicable", amount_inr: null },
        delivery: { status: "not_applicable", amount_inr: null },
      },
      bulk_discount_inr: 0,
      gst: { treatment: "not_applicable", rate_percent: null },
      terms_note: "",
    });
    assert.equal(immutableReissue.status, 409);

    const adminQuote = await request(app).get(`/api/v1/admin/quotations/${quoteId}`).set(authAdmin);
    assert.equal(adminQuote.status, 200);
    const download = await request(app).get(`/api/v1/quotations/${quoteId}`).set(authA);
    assert.equal(download.status, 200);
    assert.equal(download.headers["content-type"].includes("application/pdf"), true);
    assert.equal(download.body.subarray(0, 4).toString(), "%PDF");

    const quoteNote = await request(app).post(`/api/v1/admin/notes/quotation/${quoteId}`).set(authAdmin).send({
      note: "Internal Stage 9 note; never expose to customer.",
    });
    assert.equal(quoteNote.status, 201);
    const customerQuote = await request(app).get(`/api/v1/quotations/${quoteId}/details`).set(authA);
    assert.equal(JSON.stringify(customerQuote.body).includes("Internal Stage 9 note"), false);

    const accepted = await request(app).post(`/api/v1/quotations/${quoteId}/accept`).set(authA).send({});
    assert.equal(accepted.status, 200);
    assert.equal(accepted.body.quotation.status, "accepted");
    const orderResponse = await request(app).post("/api/v1/admin/orders").set(authAdmin).send({ quotation_id: quoteId });
    assert.equal(orderResponse.status, 201, JSON.stringify(orderResponse.body));
    const orderId = String(orderResponse.body.order._id);
    assert.equal(orderResponse.body.order.total_price_inr, 767);
    assert.equal(orderResponse.body.order.order_snapshot.products[0].quantity_per_hamper, 2);
    assert.equal(orderResponse.body.order.order_snapshot.product_positions[0].pos_x, 0.42);
    assert.equal(orderResponse.body.order.order_snapshot.personalisation.ribbon_colour, "burgundy");
    const duplicateOrder = await request(app).post("/api/v1/admin/orders").set(authAdmin).send({ quotation_id: quoteId });
    assert.equal(duplicateOrder.status, 409);

    const tracking = await request(app).patch(`/api/v1/admin/orders/${orderId}`).set(authAdmin).send({
      status: "processing",
      tracking_number: "STAGE9-TEST-TRACKING",
      courier_name: "Disposable verification courier",
      estimated_delivery_date: new Date(Date.now() + 20 * 86_400_000).toISOString(),
      customer_note: "Disposable tracking update.",
    });
    assert.equal(tracking.status, 200);
    const ownOrder = await request(app).get(`/api/v1/orders/${orderId}`).set(authA);
    const otherOrder = await request(app).get(`/api/v1/orders/${orderId}`).set(authB);
    assert.equal(ownOrder.status, 200);
    assert.equal(ownOrder.body.tracking_number, "STAGE9-TEST-TRACKING");
    assert.equal(ownOrder.body.order_snapshot.products[0].product_id, productId);
    assert.equal(otherOrder.status, 404);

    const enquiryUpdate = await request(app).patch(`/api/v1/admin/enquiries/${enquiryId}`).set(authAdmin).send({
      status: "in_review",
      public_response: "Disposable response for verification.",
    });
    assert.equal(enquiryUpdate.status, 200);
    const customerEnquiry = await request(app).get(`/api/v1/enquiries/${enquiryId}`).set(authA);
    assert.equal(customerEnquiry.body.enquiry.public_response, "Disposable response for verification.");

    const feedbackResponse = await request(app).post("/api/v1/feedback").set(authA).send({
      category: "overall_experience",
      rating: 5,
      comments: "Disposable Stage 9 feedback.",
    });
    assert.equal(feedbackResponse.status, 201);
    const feedbackId = String(feedbackResponse.body._id);
    const feedbackReview = await request(app).patch(`/api/v1/admin/feedback/${feedbackId}`).set(authAdmin).send({
      review_status: "reviewed",
      admin_response: "Disposable public response.",
    });
    assert.equal(feedbackReview.status, 200);
    const customerFeedback = await request(app).get("/api/v1/feedback").set(authA);
    assert.equal(customerFeedback.body.feedback[0].admin_response, "Disposable public response.");

    const productUpdate = await request(app).patch(`/api/v1/admin/products/${productId}`).set(authAdmin).send({
      listed_sale_price_inr: 150,
    });
    assert.equal(productUpdate.status, 200);
    const quoteSnapshot = await Quotation.findById(new mongoose.Types.ObjectId(quoteId)).lean();
    assert.equal(quoteSnapshot?.products[0].unit_price_inr, 100, "Existing quotation estimates must remain immutable.");
    assert.equal(quoteSnapshot?.final_terms?.products[0].unit_price_inr, 100);
    const currentProduct = await request(app).get(`/api/v1/catalogue/${productId}`);
    assert.equal(currentProduct.body.listed_sale_price_inr, 150, "Public catalogue price must read the MongoDB canonical record.");

    const unauthorizedRequests = await Promise.all([
      request(app).get("/api/v1/admin/products"),
      request(app).get("/api/v1/admin/orders"),
      request(app).get("/api/v1/admin/feedback"),
      request(app).get("/api/v1/admin/audit"),
    ]);
    assert.deepEqual(unauthorizedRequests.map((response) => response.status), [401, 401, 401, 401]);
    assert.ok(await AuditEvent.exists({ admin_id: admin._id }));
    assert.ok(await AdminNote.exists({ entity_type: "quotation", entity_id: quoteId }));

    console.info("Stage 9 live Atlas checks passed: admin authorization, Mongo product/inventory/supplier persistence, immutable quote math/PDF, customer acceptance, order creation/tracking, feedback, and owner isolation.");
  } finally {
    await cleanupTestData();
    await disconnectDB();
  }
}

run().catch((error: unknown) => {
  console.error("Stage 9 admin checks failed:", error);
  process.exitCode = 1;
});
