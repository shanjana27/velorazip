import { expect, test } from "@playwright/test";

test("requirements wizard validates, persists, reviews, and hands off the supported recommendation request", async ({ page }) => {
  test.setTimeout(60_000);

  await page.goto("/create/requirements");
  await expect(page.getByRole("heading", { name: "Share your gifting requirements", exact: true })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Hamper creation progress" })).toBeVisible();

  const continueButton = page.getByRole("button", { name: "Continue" });
  await continueButton.click();
  await expect(page.getByRole("alert")).toContainText("Choose an occasion");

  await page.getByRole("radio", { name: "Other" }).check();
  await page.getByLabel("Your occasion").fill("Team appreciation evening");
  await continueButton.click();

  await page.getByLabel("Recipient type").fill("Employees");
  const recipientCount = page.getByLabel("Number of recipients");
  await recipientCount.fill("0");
  await continueButton.click();
  await expect(page.getByRole("alert")).toContainText("positive whole number");
  await recipientCount.fill("2.5");
  await continueButton.click();
  await expect(page.getByRole("alert")).toContainText("positive whole number");
  await recipientCount.fill("25");
  await page.getByLabel("Recipient description").fill("A distributed product team");
  await continueButton.click();

  await page.getByLabel("Budget per person (INR)").fill("1250");
  await expect(page.getByText("₹1,250.00")).toBeVisible();
  await expect(page.getByText("₹31,250.00")).toBeVisible();
  await page.getByRole("radio", { name: "Total for the order" }).check();
  const totalBudget = page.getByLabel("Total order budget (INR)");
  await totalBudget.fill("0");
  await continueButton.click();
  await expect(page.getByRole("alert")).toContainText("greater than zero");
  await totalBudget.fill("20");
  await continueButton.click();
  await expect(page.getByRole("alert")).toContainText("per-person budget must be at least");
  await page.getByLabel("Total order budget (INR)").fill("25000");
  await expect(page.getByText("₹1,000.00")).toBeVisible();
  await expect(page.getByText("₹25,000.00")).toBeVisible();
  await continueButton.click();

  const categoryGroup = page.getByRole("group", { name: "Categories" });
  await expect(categoryGroup.getByRole("checkbox").first()).toBeVisible({ timeout: 15_000 });
  const chosenCategory = await categoryGroup.getByRole("checkbox").first().locator("..").innerText();
  await categoryGroup.getByRole("checkbox").first().check();

  const materialGroup = page.getByRole("group", { name: "Materials as listed" });
  let chosenMaterial: string | null = null;
  if (await materialGroup.getByRole("checkbox").count()) {
    chosenMaterial = await materialGroup.getByRole("checkbox").first().locator("..").innerText();
    await materialGroup.getByRole("checkbox").first().check();
  }
  await expect(page.getByText(/not specific or excluded product IDs/i)).toBeVisible();
  await continueButton.click();

  await page.getByLabel("Packaging preference (optional)").fill("Neutral presentation");
  await page.getByLabel("Ribbon preference (optional)").fill("Burgundy");
  await page.getByRole("checkbox", { name: "I’d like to request a gift card" }).check();
  await page.getByLabel("Gift card message (optional)").fill("Thank you for all you do.");
  await page.getByRole("checkbox", { name: "I’d like to ask about company logo personalisation" }).check();
  await page.reload();
  await expect(page.getByText("Step 5 of 6")).toBeVisible();
  await expect(page.getByLabel("Packaging preference (optional)")).toHaveValue("Neutral presentation");
  await expect(page.getByLabel("Gift card message (optional)")).toHaveValue("Thank you for all you do.");
  await continueButton.click();

  await expect(page.getByRole("heading", { name: "Review your gifting brief." })).toBeVisible();
  await expect(page.getByText("Team appreciation evening")).toBeVisible();
  await expect(page.getByText("Employees · 25 recipients")).toBeVisible();
  await expect(page.getByRole("region", { name: "Product preferences" })).toContainText(chosenCategory);
  await expect(page.getByText("₹1,000.00")).toBeVisible();
  await expect(page.getByText("₹25,000.00")).toBeVisible();

  await page.getByRole("button", { name: "Edit budget" }).click();
  await expect(page.getByLabel("Total order budget (INR)")).toHaveValue("25000");
  await page.getByRole("button", { name: "Previous" }).click();
  await expect(page.getByLabel("Number of recipients")).toHaveValue("25");
  await continueButton.click();
  await continueButton.click();
  await continueButton.click();
  await continueButton.click();

  const viewportWidth = await page.evaluate(() => document.documentElement.clientWidth);
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth).toBeLessThanOrEqual(viewportWidth);

  await page.getByRole("button", { name: "Generate AI Recommendations" }).click();
  await expect(page).toHaveURL(/\/create\/recommendations$/);
  await expect(page.getByRole("heading", { name: "Your recommendations", exact: true })).toBeVisible();
  const savedRequest = await page.evaluate(() => JSON.parse(
    window.sessionStorage.getItem("velora-recommendation-request") || "null"
  ));
  expect(savedRequest).toEqual({
    occasion: "Team appreciation evening",
    recipient_type: "Employees",
    recipient_count: 25,
    budget_per_person_inr: 1000,
    sustainability_priority: 3,
    preferred_categories: [chosenCategory],
    preferred_materials: chosenMaterial ? [chosenMaterial] : [],
  });

  await page.setViewportSize({ width: 390, height: 844 });
  const mobileViewportWidth = await page.evaluate(() => document.documentElement.clientWidth);
  const mobileScrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(mobileScrollWidth).toBeLessThanOrEqual(mobileViewportWidth);
});
