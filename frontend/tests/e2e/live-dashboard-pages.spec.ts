import { expect, test, type Page, type TestInfo } from "@playwright/test";
import path from "node:path";

const adminEmail = process.env.VELORA_E2E_ADMIN_EMAIL;
const adminPassword = process.env.VELORA_E2E_ADMIN_PASSWORD;
const customerEmail = process.env.VELORA_E2E_CUSTOMER_EMAIL;
const customerPassword = process.env.VELORA_E2E_CUSTOMER_PASSWORD;
const screenshotDirectory = process.env.VELORA_SCREENSHOT_DIR;

async function signIn(page: Page, email: string, password: string, dashboard: string) {
  await page.goto("/login");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(new RegExp(`${dashboard.replace("/", "\\/")}(?:\\/|$)`));
}

async function capturePage(page: Page, testInfo: TestInfo, fileName: string, privateRows = false) {
  const screenshotPath = screenshotDirectory
    ? path.join(screenshotDirectory, fileName)
    : testInfo.outputPath(fileName);
  await page.screenshot({
    path: screenshotPath,
    fullPage: true,
    animations: "disabled",
    mask: [
      page.locator(".dashboard-sidebar__account small"),
      ...(privateRows
        ? [page.locator(".admin-table tbody"), page.locator(".admin-record-list")]
        : []),
    ],
    maskColor: "#682b38",
  });
}

async function expectNoHorizontalOverflow(page: Page) {
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }));
  expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport);
}

test("live admin pages render, remain responsive, and save privacy-masked screenshots", async ({ page }, testInfo) => {
  test.skip(!adminEmail || !adminPassword, "Requires a disposable authenticated admin account.");
  test.setTimeout(120_000);

  const failures: string[] = [];
  page.on("pageerror", (error) => failures.push(error.message));
  page.on("response", (response) => {
    if (response.url().includes("/api/v1/admin/") && response.status() >= 400) {
      failures.push(`Admin API ${response.status()}: ${new URL(response.url()).pathname}`);
    }
  });

  await signIn(page, adminEmail!, adminPassword!, "/admin");
  const pages = [
    { path: "/admin", name: "admin-overview" },
    { path: "/admin/products", name: "admin-products" },
    { path: "/admin/inventory", name: "admin-inventory" },
    { path: "/admin/pricing", name: "admin-suppliers-pricing" },
    { path: "/admin/customers", name: "admin-customers" },
    { path: "/admin/quotations", name: "admin-quotations" },
    { path: "/admin/enquiries", name: "admin-enquiries" },
    { path: "/admin/orders", name: "admin-orders" },
    { path: "/admin/tracking", name: "admin-tracking" },
    { path: "/admin/feedback", name: "admin-feedback" },
    { path: "/admin/profile", name: "admin-profile" },
    { path: "/admin/audit", name: "admin-audit" },
  ];

  for (const item of pages) {
    await page.goto(item.path);
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "admin dashboard navigation" })).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
    await capturePage(page, testInfo, `${item.name}.png`, true);
  }

  for (const width of [1024, 768, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/admin/orders");
    await page.waitForLoadState("networkidle");
    await expectNoHorizontalOverflow(page);
  }
  await expect(page.getByRole("button", { name: "Menu" })).toBeVisible();
  await page.getByRole("button", { name: "Menu" }).click();
  await expect(
    page.getByRole("navigation", { name: "admin dashboard navigation" }).getByRole("link", { name: "Products" })
  ).toBeVisible();
  expect(failures).toEqual([]);
});

test("live customer dashboard pages render with responsive navigation", async ({ page }, testInfo) => {
  test.skip(!customerEmail || !customerPassword, "Requires a disposable authenticated customer account.");
  test.setTimeout(90_000);

  const failures: string[] = [];
  page.on("pageerror", (error) => failures.push(error.message));
  page.on("response", (response) => {
    if (response.url().includes("/api/v1/") && response.status() >= 500) {
      failures.push(`API ${response.status()}: ${new URL(response.url()).pathname}`);
    }
  });

  await signIn(page, customerEmail!, customerPassword!, "/dashboard");
  const pages = [
    { path: "/dashboard", name: "customer-overview" },
    { path: "/dashboard/profile", name: "customer-profile" },
    { path: "/dashboard/saved-hampers", name: "customer-saved-hampers" },
    { path: "/dashboard/quotations", name: "customer-quotations" },
    { path: "/dashboard/enquiries", name: "customer-enquiries" },
    { path: "/dashboard/orders", name: "customer-orders" },
    { path: "/dashboard/track-orders", name: "customer-tracking" },
    { path: "/dashboard/feedback", name: "customer-feedback" },
  ];

  for (const item of pages) {
    await page.goto(item.path);
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "customer dashboard navigation" })).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
    await capturePage(page, testInfo, `${item.name}.png`);
  }

  for (const width of [1024, 768, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/dashboard/orders");
    await page.waitForLoadState("networkidle");
    await expectNoHorizontalOverflow(page);
  }
  await expect(page.getByRole("button", { name: "Menu" })).toBeVisible();
  await page.getByRole("button", { name: "Menu" }).click();
  await expect(
    page.getByRole("navigation", { name: "customer dashboard navigation" }).getByRole("link", { name: "My Profile" })
  ).toBeVisible();
  expect(failures).toEqual([]);
});
