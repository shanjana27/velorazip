import { expect, test } from "@playwright/test";

test("public navigation, route layouts, and mobile menu work", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") pageErrors.push(message.text());
  });

  const publicPages = [
    ["/", "Corporate gifting, considered from the very first detail."],
    ["/explore", "Explore gifts"],
    ["/how-it-works", "From a thoughtful brief to a considered hamper"],
    ["/about", "Thoughtful gifting, made easier to shape"],
    ["/sustainability", "Sustainability starts with clear evidence"],
    ["/suppliers", "Product information customers can understand"],
    ["/faq", "Frequently asked questions"],
    ["/contact", "We'd like to hear what you're planning"],
    ["/login", "Welcome back"],
    ["/register", "Create your account"],
    ["/create/requirements", "Share your gifting requirements"],
    ["/create/recommendations", "Your recommendations"],
    ["/create/designer", "Hamper Designer"],
    ["/create/personalisation", "Personalisation Studio"],
    ["/create/preview", "Final Preview"],
    ["/create/quotation", "Your Quotation Estimate"],
    ["/create/enquiry", "Submit your gifting enquiry"],
  ] as const;

  for (const [path, heading] of publicPages) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
  }

  await page.goto("/");
  await page.getByRole("button", { name: "About" }).click();
  await expect(page.getByRole("link", { name: "Frequently asked questions" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("link", { name: "Frequently asked questions" })).toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Open navigation menu" }).click();
  await expect(page.getByRole("navigation", { name: "Primary navigation" })).toBeVisible();
  await page
    .getByRole("navigation", { name: "Primary navigation" })
    .getByRole("link", { name: "How It Works" })
    .click();
  await expect(page).toHaveURL(/\/how-it-works$/);
  await expect(page.getByRole("button", { name: "Open navigation menu" })).toHaveAttribute("aria-expanded", "false");
  const viewportWidth = await page.evaluate(() => document.documentElement.clientWidth);
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth).toBeLessThanOrEqual(viewportWidth);

  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/not-a-real-page");
  await expect(page.getByRole("heading", { name: "We couldn't find that page" })).toBeVisible();
  expect(pageErrors).toEqual([]);
});
