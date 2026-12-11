import { expect, test } from "@playwright/test";

test("personalisation controls validate logos, preview settings, and restore the draft", async ({ page }) => {
  await page.goto("/create/personalisation");
  await expect(page.getByRole("heading", { name: "Personalisation Studio" })).toBeVisible();

  const logoInput = page.getByLabel("Upload company logo");
  await logoInput.setInputFiles({
    name: "unsafe.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>"),
  });
  await expect(page.getByText("Choose a PNG, JPG, or JPEG image.")).toBeVisible();

  await logoInput.setInputFiles({
    name: "oversized.png",
    mimeType: "image/png",
    buffer: Buffer.alloc(512 * 1024 + 1),
  });
  await expect(page.getByText("Logo files must be 512 KB or smaller.")).toBeVisible();

  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/bXcAAAAASUVORK5CYII=",
    "base64"
  );
  await logoInput.setInputFiles({ name: "company.png", mimeType: "image/png", buffer: png });
  await expect(page.getByAltText("Company logo preview")).toBeVisible();
  await expect(page.getByAltText("Applied company logo")).toHaveCount(0);
  await page.getByRole("button", { name: "Apply logo" }).click();
  await expect(page.getByAltText("Applied company logo")).toBeVisible();

  await page.getByLabel("Company name").fill("Acme & Co");
  await expect(page.getByLabel("Company branding")).toContainText("Acme & Co");
  await page.getByLabel("Add a decorative ribbon").check();
  await page.getByLabel("Ribbon colour").selectOption("burgundy");
  await page.getByLabel("Ribbon style").selectOption("double");
  await expect(page.locator(".hamper-ribbon--burgundy.hamper-ribbon--double")).toBeVisible();

  await page.getByLabel("Card design").selectOption("champagne");
  await page.getByLabel("Personalised message").fill("Thank you for all that you do.");
  await page.getByLabel("Typography").selectOption("script");
  await page.getByLabel("Text alignment").selectOption("right");
  await expect(page.getByRole("article", { name: "Gift card preview" }))
    .toContainText("Thank you for all that you do.");
  await expect(page.locator(".personalisation-card--champagne.personalisation-card--font-script"))
    .toBeVisible();
  await expect(page.locator(".personalisation-card__message--right")).toBeVisible();

  await page.getByRole("button", { name: "Remove message and reset card" }).click();
  await expect(page.getByLabel("Personalised message")).toHaveValue("");
  await page.getByRole("button", { name: "Remove logo" }).click();
  await expect(page.getByAltText("Applied company logo")).toHaveCount(0);
  await page.getByLabel("Add a decorative ribbon").uncheck();
  await expect(page.locator(".hamper-ribbon")).toHaveCount(0);

  const savedDraft = await page.evaluate(() =>
    JSON.parse(sessionStorage.getItem("velora-personalisation") ?? "null")
  );
  await page.reload();
  await expect(page.getByLabel("Company name")).toHaveValue("Acme & Co");
  await expect(page.getByLabel("Personalised message")).toHaveValue("");
  expect(savedDraft.company_logo_data_url).toBeNull();
  expect(savedDraft.ribbon_enabled).toBe(false);

  await page.setViewportSize({ width: 390, height: 844 });
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }));
  expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport);
});
