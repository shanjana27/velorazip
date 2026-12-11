import { expect, test } from "@playwright/test";

test("saved hampers reopen, update, copy, survive reload, and delete", async ({ page }) => {
  const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/bXcAAAAASUVORK5CYII=";
  const product = {
    product_id: "KOT001",
    product_name: "Ceramic keepsake",
    category: "Home",
    listed_sale_price_inr: 750,
    listed_regular_price_inr: 900,
    material_as_listed: "Ceramic",
    product_type: "Gift",
    tags: "",
    sustainability_evidence_note: "",
    stock_quantity: "Available",
    minimum_order_quantity: "1",
    custom_branding_available: "No",
    bulk_availability: "Yes",
    stock_status: "Available",
    occasion_tags: "",
    image_filename: "",
    image_url_path: "",
    product_page_url: "",
    price_usage_note: "Listed price",
    data_status: "verified",
  };
  const original = {
    id: "saved-1",
    _id: "saved-1",
    name: "Welcome hamper",
    occasion: "Employee appreciation",
    recipient_type: "Employees",
    recipient_count: 3,
    budget_per_person_inr: 9000,
    sustainability_priority: 3,
    preferred_categories: ["Home"],
    preferred_materials: [],
    selected_products: ["KOT001"],
    product_quantities: [{ product_id: "KOT001", quantity_per_hamper: 2 }],
    product_positions: [{
      product_id: "KOT001",
      pos_x: 0.45,
      pos_y: 0.62,
      layer: 3,
      manual_position: false,
    }],
    personalisation: {
      company_name: "Acme",
      company_logo_data_url: png,
      ribbon_enabled: true,
      ribbon_colour: "burgundy",
      ribbon_style: "double",
      gift_card_template: "champagne",
      gift_card_message: "Welcome aboard",
      gift_card_font: "serif",
      gift_card_alignment: "center",
    },
    updated_at: "2026-12-10T10:00:00.000Z",
  };
  let records = [structuredClone(original)];
  let nextId = 2;
  let updatedPayload: Record<string, unknown> | null = null;
  let createdPayload: Record<string, unknown> | null = null;

  await page.addInitScript(() => sessionStorage.setItem("velora-auth-token", "test-token"));
  await page.route("**/api/v1/auth/me", (route) => route.fulfill({
    json: { id: "customer-1", name: "Customer", email: "customer@example.test", role: "customer" },
  }));
  await page.route("**/api/v1/catalogue", (route) => route.fulfill({ json: { products: [product] } }));
  await page.route("**/api/v1/hampers**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const id = url.pathname.split("/").pop();
    if (request.method() === "GET" && id === "hampers") {
      return route.fulfill({
        json: {
          hampers: records.map((record) => ({
            ...record,
            personalisation: {
              ...record.personalisation,
              company_logo_data_url: null,
              company_logo_uploaded: Boolean(record.personalisation.company_logo_data_url),
            },
          })),
        },
      });
    }
    if (request.method() === "GET" && id) {
      const record = records.find((item) => item.id === id);
      return record ? route.fulfill({ json: record }) : route.fulfill({ status: 404, json: { error: "Hamper not found" } });
    }
    if (request.method() === "PUT" && id) {
      updatedPayload = request.postDataJSON();
      const index = records.findIndex((item) => item.id === id);
      records[index] = {
        ...records[index],
        ...(updatedPayload as typeof original),
        updated_at: "2026-12-11T10:00:00.000Z",
      };
      return route.fulfill({ json: records[index] });
    }
    if (request.method() === "POST") {
      createdPayload = request.postDataJSON();
      const record = {
        ...original,
        ...(createdPayload as typeof original),
        id: `saved-${nextId++}`,
        updated_at: "2026-12-11T11:00:00.000Z",
      };
      records.push(record);
      return route.fulfill({ status: 201, json: record });
    }
    if (request.method() === "DELETE" && id) {
      records = records.filter((item) => item.id !== id);
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });

  await page.goto("/dashboard/saved-hampers");
  await expect(page.getByRole("heading", { name: "Welcome hamper" })).toBeVisible();
  await page.locator(".saved-hamper-card").first()
    .getByRole("button", { name: "Final preview & quotation" }).click();
  await expect(page.getByRole("heading", { name: "Final Preview" })).toBeVisible();
  await expect(page.getByLabel("Company branding")).toContainText("Acme");
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Welcome hamper" })).toBeVisible();
  await page.getByRole("button", { name: "Open & edit" }).click();
  await expect(page).toHaveURL(/\/create\/designer$/);
  await expect(page.locator(".hamper-product")).toHaveCount(1);
  await expect(page.locator(".hamper-product__qty")).toHaveText("2");
  await expect(page.locator(".hamper-product")).toHaveAttribute(
    "style",
    /left:\s*45%;\s*top:\s*62%/
  );
  await page.getByRole("button", { name: "Continue →" }).click();
  await expect(page.getByLabel("Company name")).toHaveValue("Acme");
  await expect(page.getByLabel("Personalised message")).toHaveValue("Welcome aboard");
  await expect(page.locator(".hamper-ribbon--burgundy")).toBeVisible();

  await page.getByLabel("Company name").fill("Acme Group");
  await page.getByLabel("Ribbon colour").selectOption("blush");
  await page.getByRole("button", { name: "Update Hamper" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Hamper saved successfully." }).last())
    .toBeVisible();
  expect(updatedPayload).not.toBeNull();
  expect(updatedPayload?.name).toBe("Welcome hamper");
  expect((updatedPayload?.product_positions as typeof original.product_positions).map(
    ({ pos_x, pos_y, layer }) => ({ pos_x, pos_y, layer })
  )).toEqual(original.product_positions.map(({ pos_x, pos_y, layer }) => ({ pos_x, pos_y, layer })));
  expect((updatedPayload?.personalisation as { company_name: string }).company_name).toBe("Acme Group");

  await page.getByRole("button", { name: "My saved hampers" }).click();
  await expect(page.getByRole("heading", { name: "Saved Hampers" })).toBeVisible();
  await page.getByRole("button", { name: "Save as new" }).click();
  await expect(page).toHaveURL(/\/create\/personalisation$/);
  await expect(page.getByLabel("Hamper name")).toHaveValue("Welcome hamper — Copy");
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem("velora-current-hamper-id")))
    .toBeNull();
  const createRequest = page.waitForRequest((request) =>
    request.url().endsWith("/api/v1/hampers") && request.method() === "POST"
  );
  await page.getByRole("button", { name: "Save Hamper", exact: true }).click();
  await createRequest;
  await expect(page.getByRole("status").filter({ hasText: "Hamper saved successfully." }).last())
    .toBeVisible();
  expect(createdPayload?.name).toBe("Welcome hamper — Copy");
  expect((createdPayload?.product_positions as typeof original.product_positions).map(
    ({ pos_x, pos_y, layer }) => ({ pos_x, pos_y, layer })
  )).toEqual(original.product_positions.map(({ pos_x, pos_y, layer }) => ({ pos_x, pos_y, layer })));

  await page.getByRole("button", { name: "My saved hampers" }).click();
  await page.reload();
  await expect(page.locator(".saved-hamper-card")).toHaveCount(2);
  await page.locator(".saved-hamper-card").first().getByRole("button", { name: "Open & edit" }).click();
  await expect(page.locator(".hamper-product__qty")).toHaveText("2");
  await expect(page.locator(".hamper-product")).toHaveAttribute(
    "style",
    /left:\s*45%;\s*top:\s*62%/
  );
  await page.getByRole("button", { name: "Continue →" }).click();
  await expect(page.getByLabel("Company name")).toHaveValue("Acme Group");
  await expect(page.getByLabel("Personalised message")).toHaveValue("Welcome aboard");
  await page.getByRole("button", { name: "My saved hampers" }).click();
  await expect(page.locator(".saved-hamper-card")).toHaveCount(2);
  await page.locator(".saved-hamper-card").last().getByRole("button", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete hamper" }).click();
  await expect(page.locator(".saved-hamper-card")).toHaveCount(1);
});
