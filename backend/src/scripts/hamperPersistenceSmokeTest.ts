import assert from "node:assert/strict";
import { randomUUID } from "crypto";
import dotenv from "dotenv";
import mongoose from "mongoose";
import path from "path";
import request from "supertest";
import { createApp } from "../app";
import { connectDB, disconnectDB } from "../config/db";
import { Hamper } from "../models/Hamper";
import { User } from "../models/User";
import { getCatalogueProducts } from "../services/catalogue";

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const verificationId = randomUUID();
const testEmails = [
  `velora-stage6-a-${verificationId}@example.test`,
  `velora-stage6-b-${verificationId}@example.test`,
];
const testNames = [
  `Stage6 Verification A ${verificationId}`,
  `Stage6 Verification B ${verificationId}`,
];
const logoDataUrl = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/bXcAAAAASUVORK5CYII=";

function hamperPayload(name: string, products: string[]) {
  return {
    name,
    occasion: "Stage 6 persistence verification",
    recipient_type: "Employees",
    recipient_count: 2,
    budget_per_person_inr: 10000,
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
      pos_x: index === 0 ? 0.41 : 0.63,
      pos_y: index === 0 ? 0.55 : 0.67,
      layer: index + 2,
      manual_position: true,
    })),
    personalisation: {
      company_name: "Stage 6 Verification",
      company_logo_data_url: logoDataUrl,
      ribbon_enabled: true,
      ribbon_colour: "burgundy" as "champagne" | "burgundy" | "blush" | "ivory",
      ribbon_style: "double" as const,
      gift_card_template: "champagne" as "ivory" | "champagne" | "burgundy",
      gift_card_message: "Thank you for everything.",
      gift_card_font: "serif" as const,
      gift_card_alignment: "center" as const,
    },
    status: "draft" as const,
  };
}

async function run(): Promise<void> {
  await connectDB();
  const app = createApp();

  try {
    const products = (await getCatalogueProducts())
      .filter((product: Record<string, unknown>) =>
        /^KOT\d{3}$/.test(String(product.product_id)) &&
        Number.isFinite(Number(product.listed_sale_price_inr))
      )
      .map((product: Record<string, unknown>) => String(product.product_id));
    assert.ok(products.length >= 2, "Two live catalogue products are required for persistence verification.");
    const [productA, productB] = products;

    const accountA = await request(app).post("/api/v1/auth/register").send({
      name: testNames[0],
      email: testEmails[0],
      password: `Stage6-${verificationId}-A`,
    });
    assert.equal(accountA.status, 201, "Customer A test account registration must succeed.");
    const tokenA = accountA.body.token as string;
    const userIdA = accountA.body.user.id as string;

    const accountB = await request(app).post("/api/v1/auth/register").send({
      name: testNames[1],
      email: testEmails[1],
      password: `Stage6-${verificationId}-B`,
    });
    assert.equal(accountB.status, 201, "Customer B test account registration must succeed.");
    const tokenB = accountB.body.token as string;
    const userIdB = accountB.body.user.id as string;

    const createdA = await request(app)
      .post("/api/v1/hampers")
      .set("Authorization", `Bearer ${tokenA}`)
      .send(hamperPayload(`Stage 6 ${verificationId} A`, [productA]));
    assert.equal(createdA.status, 201, "Customer A must create an authenticated hamper.");
    const hamperIdA = String(createdA.body.id);

    const createdB = await request(app)
      .post("/api/v1/hampers")
      .set("Authorization", `Bearer ${tokenB}`)
      .send(hamperPayload(`Stage 6 ${verificationId} B`, [productB]));
    assert.equal(createdB.status, 201, "Customer B must create an authenticated hamper.");
    const hamperIdB = String(createdB.body.id);

    const unauthenticated = await Promise.all([
      request(app).post("/api/v1/hampers").send(hamperPayload("Unauthenticated", [productA])),
      request(app).get("/api/v1/hampers"),
      request(app).get(`/api/v1/hampers/${hamperIdA}`),
      request(app).put(`/api/v1/hampers/${hamperIdA}`).send(hamperPayload("Unauthenticated", [productA])),
      request(app).delete(`/api/v1/hampers/${hamperIdA}`),
    ]);
    assert.deepEqual(unauthenticated.map((response) => response.status), [401, 401, 401, 401, 401]);

    const rawCreatedA = await Hamper.findById(new mongoose.Types.ObjectId(hamperIdA))
      .select("+personalisation.company_logo_data_url")
      .lean();
    assert.ok(rawCreatedA, "Created hamper must be present in MongoDB.");
    assert.equal(rawCreatedA.personalisation?.company_logo_data_url, logoDataUrl);
    assert.equal(String(rawCreatedA.user_id), userIdA);

    const partialUpdateA = await request(app)
      .put(`/api/v1/hampers/${hamperIdA}`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ name: `Stage 6 ${verificationId} A partial update` });
    assert.equal(partialUpdateA.status, 200, "Partial updates must remain supported.");

    const listA = await request(app)
      .get("/api/v1/hampers")
      .set("Authorization", `Bearer ${tokenA}`);
    const listB = await request(app)
      .get("/api/v1/hampers")
      .set("Authorization", `Bearer ${tokenB}`);
    assert.deepEqual(listA.body.hampers.map((hamper: { id: string }) => hamper.id), [hamperIdA]);
    assert.deepEqual(listB.body.hampers.map((hamper: { id: string }) => hamper.id), [hamperIdB]);
    assert.equal(listA.body.hampers[0].personalisation.company_logo_uploaded, true);
    assert.equal(listA.body.hampers[0].personalisation.company_logo_data_url, null);

    const readA = await request(app)
      .get(`/api/v1/hampers/${hamperIdA}`)
      .set("Authorization", `Bearer ${tokenA}`);
    const readB = await request(app)
      .get(`/api/v1/hampers/${hamperIdB}`)
      .set("Authorization", `Bearer ${tokenB}`);
    assert.equal(readA.status, 200);
    assert.equal(readB.status, 200);
    assert.equal(readA.body.personalisation.company_logo_data_url, logoDataUrl);

    const updatePayload = hamperPayload(`Stage 6 ${verificationId} A updated`, [productA, productB]);
    updatePayload.product_quantities = [
      { product_id: productA, quantity_per_hamper: 5 },
      { product_id: productB, quantity_per_hamper: 3 },
    ];
    updatePayload.product_positions = [
      { product_id: productA, pos_x: 0.72, pos_y: 0.58, layer: 3, manual_position: true },
      { product_id: productB, pos_x: 0.28, pos_y: 0.68, layer: 4, manual_position: true },
    ];
    updatePayload.personalisation.company_name = "Stage 6 Updated Branding";
    updatePayload.personalisation.ribbon_colour = "blush";
    updatePayload.personalisation.gift_card_template = "burgundy";
    updatePayload.personalisation.gift_card_message = "Updated appreciation message.";

    const updatedA = await request(app)
      .put(`/api/v1/hampers/${hamperIdA}`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send(updatePayload);
    assert.equal(updatedA.status, 200, "Customer A must update their own hamper.");

    const storedA = await Hamper.findById(new mongoose.Types.ObjectId(hamperIdA))
      .select("+personalisation.company_logo_data_url")
      .lean();
    assert.ok(storedA, "Updated hamper must be present in MongoDB.");
    assert.deepEqual(storedA.selected_products, [productA, productB]);
    assert.deepEqual(storedA.product_quantities, [
      { product_id: productA, quantity_per_hamper: 5 },
      { product_id: productB, quantity_per_hamper: 3 },
    ]);
    assert.deepEqual(
      storedA.product_positions?.map(({ pos_x, pos_y, layer }) => ({ pos_x, pos_y, layer })),
      [{ pos_x: 0.72, pos_y: 0.58, layer: 3 }, { pos_x: 0.28, pos_y: 0.68, layer: 4 }]
    );
    assert.equal(storedA.personalisation?.company_name, "Stage 6 Updated Branding");
    assert.equal(storedA.personalisation?.company_logo_data_url, logoDataUrl);
    assert.equal(storedA.personalisation?.ribbon_enabled, true);
    assert.equal(storedA.personalisation?.ribbon_colour, "blush");
    assert.equal(storedA.personalisation?.ribbon_style, "double");
    assert.equal(storedA.personalisation?.gift_card_template, "burgundy");
    assert.equal(storedA.personalisation?.gift_card_message, "Updated appreciation message.");
    assert.equal(storedA.personalisation?.gift_card_font, "serif");
    assert.equal(storedA.personalisation?.gift_card_alignment, "center");
    assert.equal(String(storedA.user_id), userIdA);

    const customerBReadA = await request(app)
      .get(`/api/v1/hampers/${hamperIdA}`)
      .set("Authorization", `Bearer ${tokenB}`);
    const customerBUpdateA = await request(app)
      .put(`/api/v1/hampers/${hamperIdA}`)
      .set("Authorization", `Bearer ${tokenB}`)
      .send(updatePayload);
    const customerBDeleteA = await request(app)
      .delete(`/api/v1/hampers/${hamperIdA}`)
      .set("Authorization", `Bearer ${tokenB}`);
    const customerAReadB = await request(app)
      .get(`/api/v1/hampers/${hamperIdB}`)
      .set("Authorization", `Bearer ${tokenA}`);
    const customerAUpdateB = await request(app)
      .put(`/api/v1/hampers/${hamperIdB}`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send(updatePayload);
    const customerADeleteB = await request(app)
      .delete(`/api/v1/hampers/${hamperIdB}`)
      .set("Authorization", `Bearer ${tokenA}`);
    assert.deepEqual(
      [
        customerBReadA.status,
        customerBUpdateA.status,
        customerBDeleteA.status,
        customerAReadB.status,
        customerAUpdateB.status,
        customerADeleteB.status,
      ],
      [404, 404, 404, 404, 404, 404]
    );

    const persistedA = await request(app)
      .get(`/api/v1/hampers/${hamperIdA}`)
      .set("Authorization", `Bearer ${tokenA}`);
    assert.equal(persistedA.status, 200);
    assert.equal(persistedA.body.personalisation.company_logo_data_url, logoDataUrl);
    assert.equal(persistedA.body.product_positions[0].pos_x, 0.72);
    assert.equal(persistedA.body.product_quantities[0].quantity_per_hamper, 5);

    assert.equal((await request(app).delete(`/api/v1/hampers/${hamperIdA}`)
      .set("Authorization", `Bearer ${tokenA}`)).status, 204);
    assert.equal((await request(app).delete(`/api/v1/hampers/${hamperIdB}`)
      .set("Authorization", `Bearer ${tokenB}`)).status, 204);
    assert.equal(await Hamper.findById(hamperIdA).lean(), null);
    assert.equal(await Hamper.findById(hamperIdB).lean(), null);
    assert.equal(await User.findById(userIdA).lean().then((user) => Boolean(user)), true);
    assert.equal(await User.findById(userIdB).lean().then((user) => Boolean(user)), true);

    console.info("Live Atlas hamper verification passed.");
    console.info("Authenticated create/read/update/delete and fresh MongoDB reads passed.");
    console.info("Two-customer list, read, update, and delete isolation passed.");
    console.info("Logo persisted privately; list response omitted logo data; unauthenticated requests returned 401.");
  } finally {
    try {
      const disposableUsers = await User.find({
        email: { $in: testEmails },
        name: { $in: testNames },
      }).select("_id").lean();
      const disposableUserIds = disposableUsers.map((user) => user._id);
      await Hamper.deleteMany({ user_id: { $in: disposableUserIds } });
      await User.deleteMany({
        _id: { $in: disposableUserIds },
        email: { $in: testEmails },
        name: { $in: testNames },
      });
      const remaining = await Hamper.countDocuments({ user_id: { $in: disposableUserIds } });
      const remainingUsers = await User.countDocuments({
        _id: { $in: disposableUserIds },
        email: { $in: testEmails },
        name: { $in: testNames },
      });
      assert.equal(remaining, 0, "All verification hampers must be removed.");
      assert.equal(remainingUsers, 0, "All disposable verification accounts must be removed.");
      console.info("Verification hamper documents and disposable user accounts were removed.");
    } finally {
      await disconnectDB();
    }
  }
}

run().catch((error: unknown) => {
  const reason = error instanceof Error ? error.message : "unknown error";
  console.error(`Live hamper persistence verification failed: ${reason}`);
  process.exitCode = 1;
});
