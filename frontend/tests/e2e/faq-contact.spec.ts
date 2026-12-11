import { expect, test } from "@playwright/test";

test("FAQ accordion and contact validation disclose the unavailable submission endpoint", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") pageErrors.push(message.text());
  });
  await page.goto("/faq");

  const firstQuestion = page.locator(".faq-item").first();
  await firstQuestion.locator("summary").click();
  await expect(firstQuestion).toHaveAttribute("open", "");
  await expect(firstQuestion.locator(".faq-item__answer")).toBeVisible();
  await firstQuestion.locator("summary").click();
  await expect(firstQuestion).not.toHaveAttribute("open", "");

  await page.goto("/contact");
  const form = page.locator(".contact-form");
  const name = page.getByLabel("Name");
  const email = page.getByLabel("Email");
  const subject = page.getByLabel("Subject");
  const message = page.getByLabel("Message");

  expect(await form.evaluate((element: HTMLFormElement) => element.checkValidity())).toBe(false);
  await name.fill("Velora Test");
  await email.fill("not-an-email");
  await subject.fill("Product enquiry");
  await message.fill("Please share catalogue information.");
  expect(await form.evaluate((element: HTMLFormElement) => element.checkValidity())).toBe(false);

  await email.fill("test@example.com");
  expect(await form.evaluate((element: HTMLFormElement) => element.checkValidity())).toBe(true);
  await page.getByRole("button", { name: "Check and continue" }).click();
  await expect(page.getByRole("alert")).toContainText("No message was sent");
  await expect(page.getByRole("alert")).toContainText("not connected to a backend endpoint");
  expect(pageErrors).toEqual([]);
});
