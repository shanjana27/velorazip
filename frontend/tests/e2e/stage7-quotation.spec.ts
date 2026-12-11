import { expect, test } from "@playwright/test";

test("final preview, quotation PDF, enquiry submission, and customer history work responsively", async ({ page }) => {
  const user = {
    id: "customer-stage7",
    name: "Stage 7 Customer",
    email: "stage7@example.test",
    role: "customer" as const,
  };
  const logo = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/bXcAAAAASUVORK5CYII=";
  const hamper = {
    id: "hamper-stage7",
    name: "Spring appreciation",
    occasion: "Employee appreciation",
    recipient_type: "Employees",
    recipient_count: 10,
    budget_per_person_inr: 5000,
    selected_products: ["KOT001", "KOT002"],
    product_quantities: [
      { product_id: "KOT001", quantity_per_hamper: 2 },
      { product_id: "KOT002", quantity_per_hamper: 1 },
    ],
    product_positions: [
      { product_id: "KOT001", pos_x: 0.4, pos_y: 0.56, layer: 3, manual_position: true },
      { product_id: "KOT002", pos_x: 0.66, pos_y: 0.68, layer: 4, manual_position: true },
    ],
    personalisation: {
      company_name: "Stage 7 Customer",
      company_logo_data_url: logo,
      ribbon_enabled: true,
      ribbon_colour: "burgundy",
      ribbon_style: "double",
      gift_card_template: "champagne",
      gift_card_message: "With appreciation",
      gift_card_font: "serif",
      gift_card_alignment: "center",
    },
  };
  const products = [
    { product_id: "KOT001", product_name: "Ceramic Keepsake", category: "Home", listed_sale_price_inr: 1000, image_filename: "", image_url_path: "", material_as_listed: "", listed_regular_price_inr: 1200, price_usage_note: "" },
    { product_id: "KOT002", product_name: "Tea Selection", category: "Food", listed_sale_price_inr: 500, image_filename: "", image_url_path: "", material_as_listed: "", listed_regular_price_inr: 600, price_usage_note: "" },
  ];
  const companyDetails = {
    legal_name: "Stage 7 Customer Private Limited",
    contact_person: user.name,
    email: user.email,
    phone: "+91 98765 43210",
    billing_address: "10 Billing Street, Bengaluru",
    delivery_address: "20 Delivery Avenue, Bengaluru",
    gstin: "",
    occasion: hamper.occasion,
    required_delivery_date: new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10),
    recipient_count: hamper.recipient_count,
  };
  const quotation = {
    _id: "quotation-stage7",
    quotation_reference: "VQ-20260101-1234ABCD",
    status: "draft",
    hamper_id: hamper.id,
    hamper_name: hamper.name,
    occasion: hamper.occasion,
    recipient_type: hamper.recipient_type,
    recipient_count: hamper.recipient_count,
    budget_per_person_inr: hamper.budget_per_person_inr,
    company_details: companyDetails,
    products: [
      {
        product_id: "KOT001",
        product_name: "Ceramic Keepsake",
        category: "Home",
        unit_price_inr: 1000,
        quantity_per_hamper: 2,
        total_quantity: 20,
        subtotal_per_hamper_inr: 2000,
        subtotal_inr: 20000,
      },
      {
        product_id: "KOT002",
        product_name: "Tea Selection",
        category: "Food",
        unit_price_inr: 500,
        quantity_per_hamper: 1,
        total_quantity: 10,
        subtotal_per_hamper_inr: 500,
        subtotal_inr: 5000,
      },
    ],
    product_positions: hamper.product_positions,
    personalisation: hamper.personalisation,
    pricing: {
      currency: "INR" as const,
      price_basis: "catalogue_listed_prices_only" as const,
      product_subtotal_per_hamper_inr: 2500,
      product_subtotal_inr: 25000,
      packaging_charge_inr: null,
      customisation_charge_inr: null,
      delivery_charge_inr: null,
      bulk_discount_inr: null,
      gst_rate_percent: null,
      gst_amount_inr: null,
      estimated_total_inr: 25000,
      estimated_per_recipient_inr: 2500,
      estimate_status: "pending_confirmation" as const,
    },
    pdf_path: "quotations/quotation_stage7.pdf",
    price_note: "Listed catalogue prices only; additional charges and tax are pending confirmation.",
    total_order_price_inr: 25000,
    generated_at: new Date().toISOString(),
  };
  let enquiry: {
    _id: string;
    enquiry_reference: string;
    quotation_id: string;
    hamper_id: string;
    quotation_reference: string;
    status: "pending_review";
    submitted_at: string;
  } | null = null;
  let quotationPostCount = 0;
  let enquiryPostCount = 0;

  await page.addInitScript(() => {
    sessionStorage.setItem("velora-auth-token", "stage7-test-token");
    sessionStorage.setItem("velora-current-hamper-id", "hamper-stage7");
  });
  await page.route("**/api/v1/auth/me", (route) =>
    route.fulfill({ json: user })
  );
  await page.route("**/api/v1/hampers/hamper-stage7", (route) =>
    route.fulfill({ json: hamper })
  );
  await page.route("**/api/v1/catalogue", (route) =>
    route.fulfill({ json: { products } })
  );
  await page.route("**/api/v1/quotations", async (route) => {
    if (route.request().method() === "POST") {
      quotationPostCount += 1;
      const payload = route.request().postDataJSON();
      expect(payload.company_details.legal_name).toBe(companyDetails.legal_name);
      expect(payload.company_details.recipient_count).toBe(hamper.recipient_count);
      await route.fulfill({ status: 201, json: { quotation, download_url: "/api/v1/quotations/quotation-stage7" } });
      return;
    }
    if (route.request().method() === "GET") {
      await route.fulfill({ json: { quotations: [quotation] } });
      return;
    }
    await route.fulfill({ status: 405 });
  });
  await page.route("**/api/v1/quotations/quotation-stage7/details", (route) =>
    route.fulfill({ json: { quotation } })
  );
  await page.route("**/api/v1/quotations/quotation-stage7", (route) =>
    route.fulfill({ status: 200, contentType: "application/pdf", body: Buffer.from("%PDF-1.4 stage7") })
  );
  await page.route("**/api/v1/enquiries", async (route) => {
    if (route.request().method() === "POST") {
      enquiryPostCount += 1;
      quotation.status = "pending_review";
      enquiry = {
        _id: "enquiry-stage7",
        enquiry_reference: "VE-20260101-1234ABCD",
        quotation_id: quotation._id,
        hamper_id: hamper.id,
        quotation_reference: quotation.quotation_reference,
        status: "pending_review",
        submitted_at: new Date().toISOString(),
      };
      await route.fulfill({ status: 201, json: { enquiry, duplicate: false } });
      return;
    }
    await route.fulfill({ json: { enquiries: enquiry ? [enquiry] : [] } });
  });

  await page.goto("/create/preview");
  await expect(page.getByRole("heading", { name: "Final Preview" })).toBeVisible();
  await expect(page.getByLabel("Company branding")).toContainText("Stage 7 Customer");
  await expect(page.getByRole("article", { name: "Gift card preview" })).toContainText("With appreciation");
  await expect(page.getByText("Ceramic Keepsake")).toBeVisible();
  await expect(page.getByText("Tea Selection")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  const previewDimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }));
  expect(previewDimensions.content).toBeLessThanOrEqual(previewDimensions.viewport);
  await page.setViewportSize({ width: 1280, height: 900 });

  await page.getByRole("button", { name: "Create quotation estimate" }).click();
  expect(quotationPostCount).toBe(0);
  await page.getByLabel("Company / legal name").fill(companyDetails.legal_name);
  await page.getByLabel("Phone").fill(companyDetails.phone);
  await page.getByLabel("Billing address").fill(companyDetails.billing_address);
  await page.getByLabel("Delivery address").fill(companyDetails.delivery_address);
  await page.getByLabel("Required delivery date").fill(companyDetails.required_delivery_date);
  await page.getByRole("button", { name: "Create quotation estimate" }).click();
  await expect(page.getByRole("heading", { name: "Itemised products" })).toBeVisible();
  expect(quotationPostCount).toBe(1);
  await expect(page.getByText("INR 20000.00")).toBeVisible();
  await expect(page.getByText("GST rate and amount")).toBeVisible();
  await expect(page.getByText("Pending verification · not included")).toBeVisible();

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe(`${quotation.quotation_reference}.pdf`);

  await page.getByRole("button", { name: "Continue to enquiry" }).click();
  await expect(page.getByRole("heading", { name: "Submit your gifting enquiry" })).toBeVisible();
  await page.getByRole("button", { name: "Submit Enquiry" }).click();
  await expect(page.getByRole("heading", { name: "VE-20260101-1234ABCD" })).toBeVisible();
  await expect(page.getByText("pending review", { exact: true })).toBeVisible();
  expect(enquiryPostCount).toBe(1);

  await page.goto("/dashboard/quotations");
  await expect(page.getByRole("heading", { name: "My Quotations" })).toBeVisible();
  await expect(page.getByText("Quotation: pending review")).toBeVisible();
  await expect(page.getByText("Enquiry: pending review")).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }));
  expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport);
});
