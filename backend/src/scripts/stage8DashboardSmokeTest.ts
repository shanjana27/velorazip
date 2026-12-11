import assert from "node:assert/strict";
import { randomUUID } from "crypto";
import dotenv from "dotenv";
import mongoose from "mongoose";
import path from "path";
import request from "supertest";
import { createApp } from "../app";
import { connectDB, disconnectDB } from "../config/db";
import { Feedback } from "../models/Feedback";
import { Order } from "../models/Order";
import { User } from "../models/User";

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const verificationId = randomUUID();
const accountNames = [
  `Stage 8 Dashboard Verification A ${verificationId}`,
  `Stage 8 Dashboard Verification B ${verificationId}`,
];
const accountEmails = [
  `velora-stage8-a-${verificationId}@example.test`,
  `velora-stage8-b-${verificationId}@example.test`,
];

async function cleanupTestData(): Promise<void> {
  const users = await User.find({
    email: { $in: accountEmails },
  }).select("_id").lean();
  const userIds = users.map((user) => user._id);
  if (userIds.length === 0) return;

  await Promise.all([
    Feedback.deleteMany({ user_id: { $in: userIds } }),
    Order.deleteMany({ user_id: { $in: userIds } }),
  ]);
  await User.deleteMany({
    _id: { $in: userIds },
    email: { $in: accountEmails },
  });
  assert.equal(await Feedback.countDocuments({ user_id: { $in: userIds } }), 0);
  assert.equal(await Order.countDocuments({ user_id: { $in: userIds } }), 0);
  assert.equal(await User.countDocuments({ _id: { $in: userIds } }), 0);
}

async function registerCustomer(app: ReturnType<typeof createApp>, index: number) {
  const response = await request(app).post("/api/v1/auth/register").send({
    name: accountNames[index],
    email: accountEmails[index],
    password: `Stage8-${verificationId}-${index}`,
  });
  assert.equal(response.status, 201);
  assert.equal("password" in response.body.user, false);
  return {
    token: response.body.token as string,
    id: response.body.user.id as string,
  };
}

async function run(): Promise<void> {
  await connectDB();
  const app = createApp();
  let feedbackIdA = "";
  let feedbackIdB = "";

  try {
    const customerA = await registerCustomer(app, 0);
    const customerB = await registerCustomer(app, 1);
    const authA = { Authorization: `Bearer ${customerA.token}` };
    const authB = { Authorization: `Bearer ${customerB.token}` };

    const updatedProfile = await request(app)
      .patch("/api/v1/auth/me")
      .set(authA)
      .send({
        name: "Stage 8 Verified Customer",
        company_name: "Stage 8 Test Company",
        phone: "+91 98765 43210",
        company_address: "10 Verification Road, Bengaluru",
        delivery_address: "20 Gifting Avenue, Bengaluru",
      });
    assert.equal(updatedProfile.status, 200);
    assert.equal(updatedProfile.body.company_name, "Stage 8 Test Company");
    assert.equal(updatedProfile.body.role, "customer");
    assert.equal("password" in updatedProfile.body, false);

    const storedProfile = await User.findById(new mongoose.Types.ObjectId(customerA.id)).lean();
    assert.ok(storedProfile);
    assert.equal(storedProfile.company_name, "Stage 8 Test Company");
    assert.equal(storedProfile.phone, "+91 98765 43210");
    assert.equal(storedProfile.company_address, "10 Verification Road, Bengaluru");
    assert.equal(storedProfile.delivery_address, "20 Gifting Avenue, Bengaluru");

    const protectedFields = await request(app)
      .patch("/api/v1/auth/me")
      .set(authA)
      .send({ role: "admin", email: "attacker@example.test", password: "unsafe-password" });
    assert.equal(protectedFields.status, 400);
    const profileAfterRejectedUpdate = await request(app).get("/api/v1/auth/me").set(authA);
    assert.equal(profileAfterRejectedUpdate.body.role, "customer");
    assert.equal(profileAfterRejectedUpdate.body.email, accountEmails[0]);
    assert.equal(profileAfterRejectedUpdate.body.name, "Stage 8 Verified Customer");
    const profileB = await request(app).get("/api/v1/auth/me").set(authB);
    assert.equal(profileB.body.id, customerB.id);
    assert.equal(profileB.body.email, accountEmails[1]);
    assert.equal(profileB.body.company_name, "");

    const bodyA = {
      category: "product_quality",
      rating: 5,
      comments: "Stage 8 disposable feedback record.",
    };
    const bodyB = {
      category: "overall_experience",
      rating: 4,
      comments: "Stage 8 second disposable feedback record.",
    };
    const submittedA = await request(app).post("/api/v1/feedback").set(authA).send(bodyA);
    const submittedB = await request(app).post("/api/v1/feedback").set(authB).send(bodyB);
    assert.equal(submittedA.status, 201);
    assert.equal(submittedB.status, 201);
    feedbackIdA = String(submittedA.body._id);
    feedbackIdB = String(submittedB.body._id);

    const [storedFeedbackA, storedFeedbackB] = await Promise.all([
      Feedback.findById(new mongoose.Types.ObjectId(feedbackIdA)).lean(),
      Feedback.findById(new mongoose.Types.ObjectId(feedbackIdB)).lean(),
    ]);
    assert.equal(String(storedFeedbackA?.user_id), customerA.id);
    assert.equal(storedFeedbackA?.category, bodyA.category);
    assert.equal(storedFeedbackA?.rating, bodyA.rating);
    assert.equal(String(storedFeedbackB?.user_id), customerB.id);

    const [listA, listB, crossA, crossB, updateOther, deleteOther] = await Promise.all([
      request(app).get("/api/v1/feedback").set(authA),
      request(app).get("/api/v1/feedback").set(authB),
      request(app).get(`/api/v1/feedback/${feedbackIdA}`).set(authB),
      request(app).get(`/api/v1/feedback/${feedbackIdB}`).set(authA),
      request(app).put(`/api/v1/feedback/${feedbackIdA}`).set(authB).send({ comments: "Not allowed" }),
      request(app).delete(`/api/v1/feedback/${feedbackIdA}`).set(authB),
    ]);
    assert.deepEqual(listA.body.feedback.map((item: { _id: string }) => item._id), [feedbackIdA]);
    assert.deepEqual(listB.body.feedback.map((item: { _id: string }) => item._id), [feedbackIdB]);
    assert.equal(crossA.status, 404);
    assert.equal(crossB.status, 404);
    assert.equal(updateOther.status, 404);
    assert.equal(deleteOther.status, 404);

    const testOrders = await Order.create([
      {
        user_id: customerA.id,
        hamper_id: new mongoose.Types.ObjectId(),
        order_reference: `STAGE8-${verificationId}-A`,
        recipient_count: 2,
        unit_price_inr: 100,
        total_price_inr: 200,
        status: "processing",
        status_history: [{
          status: "processing",
          changed_at: new Date(),
          customer_note: "Disposable verification entry.",
        }],
      },
      {
        user_id: customerB.id,
        hamper_id: new mongoose.Types.ObjectId(),
        order_reference: `STAGE8-${verificationId}-B`,
        recipient_count: 1,
        unit_price_inr: 150,
        total_price_inr: 150,
        status: "placed",
      },
    ]);
    const orderIdA = String(testOrders[0]._id);
    const orderIdB = String(testOrders[1]._id);
    const [ordersA, ordersB, orderA, orderB, orderUpdate, orderDelete] = await Promise.all([
      request(app).get("/api/v1/orders").set(authA),
      request(app).get("/api/v1/orders").set(authB),
      request(app).get(`/api/v1/orders/${orderIdA}`).set(authA),
      request(app).get(`/api/v1/orders/${orderIdA}`).set(authB),
      request(app).put(`/api/v1/orders/${orderIdA}`).set(authB).send({ status: "delivered" }),
      request(app).delete(`/api/v1/orders/${orderIdA}`).set(authB),
    ]);
    assert.deepEqual(ordersA.body.orders.map((order: { _id: string }) => order._id), [orderIdA]);
    assert.deepEqual(ordersB.body.orders.map((order: { _id: string }) => order._id), [orderIdB]);
    assert.equal(orderA.status, 200);
    assert.equal(orderA.body.status_history[0].status, "processing");
    assert.equal(orderB.status, 404);
    assert.equal(orderUpdate.status, 404);
    assert.equal(orderDelete.status, 404);

    const customerOrderAttempt = await request(app)
      .post("/api/v1/orders")
      .set(authA)
      .send({ hamper_id: new mongoose.Types.ObjectId().toString() });
    assert.equal(customerOrderAttempt.status, 409);
    assert.equal(customerOrderAttempt.body.error.includes("authorized"), true);
    assert.equal(await Order.countDocuments({ user_id: customerA.id }), 1);

    console.info("Stage 8 live database checks passed: profile allowlist, feedback persistence/ownership, order read isolation, and customer order-creation denial.");
  } finally {
    await cleanupTestData();
    await disconnectDB();
  }
}

run().catch((error: unknown) => {
  const reason = error instanceof Error ? error.name : "unknown error";
  console.error(`Stage 8 dashboard checks failed (${reason}).`);
  process.exitCode = 1;
});
