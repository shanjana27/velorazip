import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../app";
import {
  CreateEnquirySchema,
  FeedbackSchema,
  ProfileUpdateSchema,
  QuotationSchema,
  SaveHamperSchema,
} from "../utils/validate";
import { calculateHamperPrice } from "../services/pricingService";

async function run(): Promise<void> {
  const app = createApp();
  const health = await request(app).get("/health");
  assert.equal(health.status, 503);
  assert.equal(health.body.database.status, "disconnected");
  assert.equal(health.body.database.name, null);

  assert.equal((await request(app).post("/api/v1/hampers").send({})).status, 401);
  assert.equal((await request(app).get("/api/v1/hampers")).status, 401);
  assert.equal((await request(app).get("/api/v1/hampers/507f1f77bcf86cd799439011")).status, 401);
  assert.equal((await request(app).put("/api/v1/hampers/507f1f77bcf86cd799439011").send({})).status, 401);
  assert.equal((await request(app).delete("/api/v1/hampers/507f1f77bcf86cd799439011")).status, 401);
  assert.equal((await request(app).get("/api/v1/orders")).status, 401);
  assert.equal((await request(app).get("/api/v1/orders/507f1f77bcf86cd799439011")).status, 401);
  assert.equal((await request(app).post("/api/v1/orders").send({})).status, 401);
  assert.equal((await request(app).get("/api/v1/feedback")).status, 401);
  assert.equal((await request(app).get("/api/v1/feedback/507f1f77bcf86cd799439011")).status, 401);
  assert.equal((await request(app).post("/api/v1/feedback").send({})).status, 401);
  assert.equal((await request(app).get("/api/v1/auth/me")).status, 401);
  assert.equal((await request(app).patch("/api/v1/auth/me").send({ name: "Changed" })).status, 401);
  assert.equal((await request(app).post("/api/v1/quotations").send({})).status, 401);
  assert.equal((await request(app).get("/api/v1/quotations")).status, 401);
  assert.equal((await request(app).get("/api/v1/quotations/507f1f77bcf86cd799439011")).status, 401);
  assert.equal((await request(app).post("/api/v1/enquiries").send({})).status, 401);
  assert.equal((await request(app).get("/api/v1/enquiries")).status, 401);
  assert.equal((await request(app).post("/api/v1/hampers/recommend").send({})).status, 400);

  const savedHamper = SaveHamperSchema.parse({
    occasion: "Employee appreciation",
    recipient_type: "Employees",
    recipient_count: 4,
    budget_per_person_inr: 10000,
    sustainability_priority: 3,
    selected_products: ["KOT001"],
    product_quantities: [{ product_id: "KOT001", quantity_per_hamper: 3 }],
  });
  assert.equal(savedHamper.product_quantities[0].quantity_per_hamper, 3);
  assert.equal(savedHamper.packaging_cost_inr, undefined);
  assert.equal(savedHamper.customisation_cost_inr, undefined);
  assert.equal(savedHamper.gst_percent, undefined);
  assert.equal(calculateHamperPrice([250 * 3]), 750);
  assert.equal(SaveHamperSchema.safeParse({
    occasion: "Employee appreciation",
    recipient_type: "Employees",
    recipient_count: 4,
    budget_per_person_inr: 10000,
    sustainability_priority: 3,
    selected_products: ["KOT001"],
    product_quantities: [{ product_id: "KOT002", quantity_per_hamper: 2 }],
  }).success, false);

  const deliveryDate = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  const validQuotationRequest = {
    hamper_id: "507f1f77bcf86cd799439011",
    company_details: {
      legal_name: "Example Company Private Limited",
      contact_person: "Test Contact",
      email: "contact@example.com",
      phone: "+91 98765 43210",
      billing_address: "10 Example Street, Bengaluru",
      delivery_address: "20 Example Avenue, Bengaluru",
      occasion: "Employee appreciation",
      required_delivery_date: deliveryDate,
      recipient_count: 4,
    },
  };
  assert.equal(QuotationSchema.safeParse(validQuotationRequest).success, true);
  assert.equal(QuotationSchema.safeParse({
    ...validQuotationRequest,
    company_details: { ...validQuotationRequest.company_details, email: "not-an-email" },
  }).success, false);
  assert.equal(QuotationSchema.safeParse({
    ...validQuotationRequest,
    company_details: { ...validQuotationRequest.company_details, required_delivery_date: "2020-01-01" },
  }).success, false);
  assert.equal(QuotationSchema.safeParse({
    ...validQuotationRequest,
    company_details: { ...validQuotationRequest.company_details, gstin: "invalid" },
  }).success, false);
  assert.equal(CreateEnquirySchema.safeParse({ quotation_id: "507f1f77bcf86cd799439011" }).success, true);
  assert.equal(ProfileUpdateSchema.safeParse({ name: "A Customer", phone: "+91 98765 43210" }).success, true);
  assert.equal(ProfileUpdateSchema.safeParse({ role: "admin" }).success, false);
  assert.equal(ProfileUpdateSchema.safeParse({ email: "attacker@example.test" }).success, false);
  assert.equal(ProfileUpdateSchema.safeParse({ password: "new-password" }).success, false);
  assert.equal(ProfileUpdateSchema.safeParse({ user_id: "507f1f77bcf86cd799439011" }).success, false);
  assert.equal(ProfileUpdateSchema.safeParse({ phone: "not a phone" }).success, false);
  assert.equal(FeedbackSchema.safeParse({
    category: "overall_experience",
    rating: 5,
    comments: "Excellent experience.",
  }).success, true);
  assert.equal(FeedbackSchema.safeParse({
    category: "delivery",
    rating: 6,
  }).success, false);
  assert.equal(FeedbackSchema.safeParse({
    occasion: "Employee appreciation",
    budget_per_person: 10000,
    recipient_count: 2,
    overall_rating: 5,
    product_satisfaction: 4,
    design_satisfaction: 5,
  }).success, true);

  const validPng = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/bXcAAAAASUVORK5CYII=";
  const personalisedHamper = SaveHamperSchema.parse({
    name: "Spring welcome gifts",
    occasion: "Employee appreciation",
    recipient_type: "Employees",
    recipient_count: 4,
    budget_per_person_inr: 10000,
    sustainability_priority: 3,
    selected_products: ["KOT001"],
    product_quantities: [{ product_id: "KOT001", quantity_per_hamper: 2 }],
    product_positions: [{
      product_id: "KOT001",
      pos_x: 0.45,
      pos_y: 0.62,
      layer: 3,
      manual_position: true,
    }],
    personalisation: {
      company_name: "Velora",
      company_logo_data_url: validPng,
      ribbon_enabled: true,
      ribbon_colour: "burgundy",
      ribbon_style: "double",
      gift_card_template: "champagne",
      gift_card_message: "With appreciation",
      gift_card_font: "serif",
      gift_card_alignment: "center",
    },
  });
  assert.equal(personalisedHamper.name, "Spring welcome gifts");
  assert.equal(personalisedHamper.product_positions[0].pos_x, 0.45);
  assert.equal(personalisedHamper.personalisation?.ribbon_colour, "burgundy");
  assert.equal(SaveHamperSchema.safeParse({
    occasion: "Employee appreciation",
    recipient_type: "Employees",
    recipient_count: 4,
    budget_per_person_inr: 10000,
    sustainability_priority: 3,
    selected_products: ["KOT001"],
    personalisation: {
      company_logo_data_url: "data:image/svg+xml;base64,PHN2Zy8+",
    },
  }).success, false);
  assert.equal(SaveHamperSchema.safeParse({
    occasion: "Employee appreciation",
    recipient_type: "Employees",
    recipient_count: 4,
    budget_per_person_inr: 10000,
    sustainability_priority: 3,
    selected_products: ["KOT001"],
    personalisation: {
      company_logo_data_url: `data:image/png;base64,${"A".repeat(700_001)}`,
    },
  }).success, false);
  assert.equal(SaveHamperSchema.safeParse({
    occasion: "Employee appreciation",
    recipient_type: "Employees",
    recipient_count: 4,
    budget_per_person_inr: 10000,
    sustainability_priority: 3,
    selected_products: ["KOT001"],
    product_positions: [{
      product_id: "KOT002",
      pos_x: 0.45,
      pos_y: 0.62,
      layer: 3,
    }],
  }).success, false);

  const invalidRegistration = await request(app)
    .post("/api/v1/auth/register")
    .send({ name: "T", email: "bad", password: "supersecret" });
  assert.equal(invalidRegistration.status, 400);
  assert.equal(JSON.stringify(invalidRegistration.body).includes("supersecret"), false);

  const malformedJson = await request(app)
    .post("/api/v1/hampers/recommend")
    .set("Content-Type", "application/json")
    .send("{");
  assert.equal(malformedJson.status, 400);

  console.info("API smoke checks passed: readiness, authentication, validation, and safe error responses.");
}

run().catch((error: unknown) => {
  const reason = error instanceof Error ? error.name : "unknown error";
  console.error(`API smoke checks failed (${reason}).`);
  process.exitCode = 1;
});
