import { expect, test } from "@playwright/test";

const user = {
  id: "customer-stage8",
  name: "Stage 8 Customer",
  email: "stage8@example.test",
  role: "customer" as const,
  company_name: "Warm Company",
  phone: "+91 98765 43210",
  company_address: "10 Example Street",
  delivery_address: "20 Gifting Avenue",
};

async function authenticate(
  page: import("@playwright/test").Page,
  onProfilePatch?: (payload: Record<string, unknown>) => void
) {
  await page.addInitScript(() => sessionStorage.setItem("velora-auth-token", "stage8-test-token"));
  await page.route("**/api/v1/auth/me", async (route) => {
    if (route.request().method() === "PATCH") {
      const payload = route.request().postDataJSON();
      onProfilePatch?.(payload);
      return route.fulfill({ json: { ...user, ...payload } });
    }
    return route.fulfill({ json: user });
  });
}

test("dashboard overview uses customer records and renders responsive navigation", async ({ page }) => {
  await authenticate(page);
  await page.route("**/api/v1/hampers", (route) => route.fulfill({
    json: { hampers: [{ id: "hamper-1", name: "Welcome design", selected_products: ["KOT001"], updated_at: "2026-06-01T10:00:00.000Z" }] },
  }));
  await page.route("**/api/v1/quotations", (route) => route.fulfill({
    json: { quotations: [{ _id: "quote-1", quotation_reference: "VQ-TEST-1", total_order_price_inr: 1000, generated_at: "2026-06-01T10:00:00.000Z" }] },
  }));
  await page.route("**/api/v1/enquiries", (route) => route.fulfill({
    json: { enquiries: [{ _id: "enquiry-1", enquiry_reference: "VE-TEST-1", status: "pending_review", submitted_at: "2026-06-01T10:00:00.000Z" }] },
  }));
  await page.route("**/api/v1/orders", (route) => route.fulfill({ json: { orders: [] } }));

  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Welcome, Stage 8 Customer" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Saved hampers\s+1/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Quotations\s+1/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Pending enquiries\s+1/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Active orders\s+0/ })).toBeVisible();
  await expect(page.getByText("Orders appear after an authorized confirmation. Enquiries and quotations are not orders.")).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Menu" }).click();
  await expect(page.getByRole("link", { name: "My Feedback" })).toBeVisible();
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }));
  expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport);
});

test("profile updates are submitted as allowlisted data and reflected in the form", async ({ page }) => {
  let updatePayload: Record<string, unknown> | null = null;
  await authenticate(page, (payload) => { updatePayload = payload; });

  await page.goto("/dashboard/profile");
  await expect(page.getByLabel("Email address")).toHaveValue(user.email);
  await page.getByLabel("Company name").fill("Updated Company");
  await page.getByLabel("Phone number").fill("+91 91234 56789");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByRole("status")).toContainText("Your profile has been updated.");
  expect(updatePayload).toEqual(expect.objectContaining({
    name: user.name,
    company_name: "Updated Company",
    phone: "+91 91234 56789",
  }));
  expect(updatePayload).not.toHaveProperty("role");
  expect(updatePayload).not.toHaveProperty("email");
  expect(updatePayload).not.toHaveProperty("password");
});

test("feedback is persisted only after backend confirmation and history is shown", async ({ page }) => {
  await authenticate(page);
  let feedback: Array<Record<string, unknown>> = [];
  await page.route("**/api/v1/feedback**", async (route) => {
    if (route.request().method() === "POST") {
      const payload = route.request().postDataJSON();
      const record = { _id: "feedback-1", ...payload, submitted_at: "2026-06-01T10:00:00.000Z" };
      feedback = [record];
      return route.fulfill({ status: 201, json: record });
    }
    const id = new URL(route.request().url()).pathname.split("/").pop();
    return id === "feedback"
      ? route.fulfill({ json: { feedback } })
      : route.fulfill({ json: { feedback: feedback.find((item) => item._id === id) } });
  });

  await page.goto("/dashboard/feedback");
  await expect(page.getByText("Your submitted feedback will appear here.")).toBeVisible();
  await page.getByLabel("Feedback category").selectOption("hamper_design");
  await page.getByLabel("Rating").selectOption("4");
  await page.locator(".customer-feedback-form textarea").fill("Elegant and thoughtful.");
  await page.getByRole("button", { name: "Submit feedback" }).click();
  await expect(page.locator(".customer-form-message--success")).toContainText("Your feedback has been received.");
  await expect(page.locator(".customer-feedback-card").getByText("Hamper design")).toBeVisible();
  await expect(page.getByText("4 / 5 rating")).toBeVisible();
  await expect(page.getByText("Elegant and thoughtful.")).toBeVisible();
});

test("orders and tracking have truthful empty states with no fabricated delivery data", async ({ page }) => {
  await authenticate(page);
  await page.route("**/api/v1/orders", (route) => route.fulfill({ json: { orders: [] } }));
  await page.goto("/dashboard/orders");
  await expect(page.getByRole("heading", { name: "No confirmed orders yet" })).toBeVisible();
  await page.getByRole("link", { name: "Track orders", exact: true }).click();
  await expect(page.getByRole("heading", { name: "No orders to track" })).toBeVisible();
  await expect(page.getByText(/No courier or delivery information is assumed/)).toBeVisible();
});

test("stored order status and customer tracking details are displayed without inference", async ({ page }) => {
  await authenticate(page);
  const order = {
    _id: "order-stage8",
    order_reference: "VO-STAGE8-001",
    hamper_id: {
      _id: "hamper-stage8",
      name: "Welcome set",
      occasion: "Employee appreciation",
      selected_products: ["KOT001", "KOT002"],
      personalisation: { company_name: "Stage 8 Company" },
    },
    quotation_id: {
      _id: "quotation-stage8",
      quotation_reference: "VQ-STAGE8-001",
      company_details: { legal_name: "Stage 8 Company Private Limited" },
    },
    recipient_count: 12,
    unit_price_inr: 750,
    total_price_inr: 9000,
    status: "shipped",
    status_history: [
      { status: "placed", changed_at: "2026-06-01T10:00:00.000Z" },
      {
        status: "shipped",
        changed_at: "2026-06-02T10:00:00.000Z",
        customer_note: "Handed to delivery partner.",
      },
    ],
    tracking_number: "TRACK-STAGE8-001",
    courier_name: "Example Courier",
    estimated_delivery_date: "2026-06-05T00:00:00.000Z",
    created_at: "2026-06-01T10:00:00.000Z",
    updated_at: "2026-06-02T10:00:00.000Z",
  };
  await page.route("**/api/v1/orders**", (route) => {
    const url = new URL(route.request().url());
    return url.pathname.endsWith("/order-stage8")
      ? route.fulfill({ json: order })
      : route.fulfill({ json: { orders: [order] } });
  });

  await page.goto("/dashboard/orders");
  await expect(page.getByRole("heading", { name: "My Orders" })).toBeVisible();
  await expect(page.getByText("VO-STAGE8-001")).toBeVisible();
  await expect(page.getByText("Stage 8 Company Private Limited")).toBeVisible();
  await expect(page.getByText("INR 9,000.00")).toBeVisible();
  await page.getByRole("link", { name: "View order tracking" }).click();
  await expect(page.getByRole("heading", { name: "VO-STAGE8-001" })).toBeVisible();
  await expect(page.getByText("Handed to delivery partner.")).toBeVisible();
  await expect(page.getByText("TRACK-STAGE8-001")).toBeVisible();
  await expect(page.getByText("Example Courier")).toBeVisible();
  await expect(page.locator(".customer-detail-panel dl")).toContainText("Estimated delivery");
  await expect(page.locator(".customer-detail-panel dl")).toContainText("2026");
});
