import { expect, test, type Page } from "@playwright/test";

async function submitRequirements(page: Page) {
  await page.goto("/create/requirements");
  await page.getByRole("radio", { name: "Employee appreciation" }).check();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Recipient type").fill("Employees");
  await page.getByLabel("Number of recipients").fill("4");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Budget per person (INR)").fill("10000");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Generate AI Recommendations" }).click();
  await expect(page).toHaveURL(/\/create\/recommendations$/);
}

test("real recommendations and optimiser results can be compared, selected, and restored", async ({ page }) => {
  test.setTimeout(90_000);
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") pageErrors.push(message.text());
  });

  const recommendationRequest = page.waitForRequest((request) =>
    request.url().endsWith("/api/v1/hampers/recommend") && request.method() === "POST"
  );
  const recommendationResponse = page.waitForResponse((response) =>
    response.url().endsWith("/api/v1/hampers/recommend") && response.request().method() === "POST"
  );
  const optimisationRequest = page.waitForRequest((request) =>
    request.url().endsWith("/api/v1/hampers/optimise") && request.method() === "POST"
  );
  const optimisationResponse = page.waitForResponse((response) =>
    response.url().endsWith("/api/v1/hampers/optimise") && response.request().method() === "POST"
  );
  await submitRequirements(page);

  const [recRequest, recResponse] = await Promise.all([recommendationRequest, recommendationResponse]);
  expect(recResponse.ok()).toBeTruthy();
  expect(recRequest.postDataJSON()).toEqual({
    occasion: "Employee appreciation",
    recipient_type: "Employees",
    recipient_count: 4,
    budget_per_person_inr: 10000,
    sustainability_priority: 3,
    preferred_categories: [],
    preferred_materials: [],
  });
  const recommendationData = await recResponse.json();
  expect(recommendationData.recommendations.length).toBeGreaterThan(0);
  await expect(page.locator(".recommendation-product-card")).toHaveCount(
    recommendationData.recommendations.length
  );
  await expect(page.getByText("Model relevance score:", { exact: false }).first()).toBeVisible();
  await expect(page.locator(".recommendation-product-card code").first()).toHaveText(
    recommendationData.recommendations[0].product_id
  );
  const firstProductImage = page.locator(".recommendation-product-card img").first();
  await firstProductImage.scrollIntoViewIfNeeded();
  await expect.poll(() =>
    firstProductImage.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)
  ).toBe(true);

  const [optRequest, optResponse] = await Promise.all([optimisationRequest, optimisationResponse]);
  expect(optResponse.ok()).toBeTruthy();
  const optimiserPayload = optRequest.postDataJSON();
  expect(optimiserPayload.budget_per_person_inr).toBe(10000);
  expect(optimiserPayload.recipient_count).toBe(4);
  expect(optimiserPayload.min_items).toBe(1);
  expect(optimiserPayload.max_items).toBe(5);
  expect(optimiserPayload.allow_over_budget).toBe(false);
  expect(optimiserPayload).not.toHaveProperty("packaging_cost_inr");
  expect(optimiserPayload).not.toHaveProperty("customisation_cost_inr");
  expect(optimiserPayload).not.toHaveProperty("gst_percent");
  expect(optimiserPayload.recommendations).toHaveLength(recommendationData.recommendations.length);

  const optimiserData = await optResponse.json();
  const options = optimiserData.hamper_options;
  expect(options).toHaveLength(3);
  await expect(page.locator(".hamper-option")).toHaveCount(options.length);
  await expect(page.locator(".optimised-hampers__price-note--caveat")).toContainText(
    "No verified packaging, customisation or tax amounts"
  );
  for (const option of options) {
    const listedProductSubtotal = option.selected_products.reduce(
      (subtotal: number, product: { listed_sale_price_inr: number }) => subtotal + product.listed_sale_price_inr,
      0
    );
    expect(option.product_cost_per_hamper_inr).toBeCloseTo(listedProductSubtotal, 2);
    expect(option.total_cost_per_hamper_inr).toBeCloseTo(
      option.product_cost_per_hamper_inr +
        option.packaging_cost_inr +
        option.customisation_cost_inr +
        option.gst_amount_inr,
      2
    );
    expect(option.total_order_cost_inr).toBeCloseTo(option.total_cost_per_hamper_inr * 4, 2);
  }
  await expect(page.locator(".hamper-option__products li").first()).toContainText(
    "1 per hamper · 4 for this order"
  );
  const hamperProductImage = page.locator(".hamper-option__product-image img").first();
  await hamperProductImage.scrollIntoViewIfNeeded();
  await expect.poll(() =>
    hamperProductImage.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)
  ).toBe(true);

  if (options.length >= 2) {
    await page.getByRole("checkbox", { name: `Compare hamper option ${options[0].option_rank}` }).check();
    await page.getByRole("checkbox", { name: `Compare hamper option ${options[1].option_rank}` }).check();
    await expect(page.getByRole("heading", { name: "A side-by-side view." })).toBeVisible();
    await expect(page.locator(".hamper-comparison thead")).toContainText(`Option ${options[0].option_rank}`);
    await expect(page.locator(".hamper-comparison thead")).toContainText(`Option ${options[1].option_rank}`);
  }
  if (options.length >= 3) {
    await page.getByRole("checkbox", { name: `Compare hamper option ${options[2].option_rank}` }).check();
    await expect(page.locator(".hamper-comparison thead")).toContainText(`Option ${options[2].option_rank}`);
  }

  await page.locator(".hamper-option").first().getByRole("button", { name: "View details" }).click();
  await expect(page.getByText("Included catalogue products", { exact: true })).toBeVisible();
  await page.locator(".hamper-option").first().getByRole("button", { name: "Select this hamper" }).click();
  await expect(page.getByText(/product IDs, per-hamper quantities and API pricing are saved/i)).toBeVisible();

  const savedFlow = await page.evaluate(() => JSON.parse(
    window.sessionStorage.getItem("velora-recommendation-flow") || "null"
  ));
  expect(savedFlow.selectedHamper.option.selected_product_ids).toEqual(options[0].selected_product_ids);
  expect(savedFlow.selectedHamper.option.total_cost_per_hamper_inr).toBe(options[0].total_cost_per_hamper_inr);
  expect(savedFlow.selectedHamper.productQuantities).toEqual(
    options[0].selected_product_ids.map((productId: string) => ({
      product_id: productId,
      quantity_per_hamper: 1,
      total_quantity: 4,
    }))
  );

  await page.setViewportSize({ width: 390, height: 844 });
  const viewportWidth = await page.evaluate(() => document.documentElement.clientWidth);
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth).toBeLessThanOrEqual(viewportWidth);

  await page.reload();
  await expect(page.locator(".hamper-option").first().getByRole("button", { name: "Selected" })).toBeVisible();
  await page.getByRole("button", { name: "Continue to customise" }).click();
  await expect(page).toHaveURL(/\/create\/designer$/);
  expect(pageErrors).toEqual([]);
});

test("recommendation failure preserves requirements and permits a real retry", async ({ page }) => {
  test.setTimeout(90_000);
  await page.route("**/api/v1/hampers/recommend", (route) => route.abort());
  await submitRequirements(page);

  await expect(page.getByRole("alert")).toContainText("recommendation service");
  expect(await page.evaluate(() => JSON.parse(
    window.sessionStorage.getItem("velora-recommendation-request") || "null"
  ))).toMatchObject({
    occasion: "Employee appreciation",
    recipient_count: 4,
    budget_per_person_inr: 10000,
  });

  await page.unroute("**/api/v1/hampers/recommend");
  const retryResponse = page.waitForResponse((response) =>
    response.url().endsWith("/api/v1/hampers/recommend") && response.request().method() === "POST"
  );
  await page.getByRole("button", { name: "Retry recommendations" }).click();
  const response = await retryResponse;
  expect(response.ok()).toBeTruthy();
  await expect(page.getByRole("heading", { name: "Products ranked for your brief." })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Hamper options, within your brief." })).toBeVisible();
});
