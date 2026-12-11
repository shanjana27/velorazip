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

async function addCatalogueProducts(page: Page, count: number) {
  const addButtons = page.locator(
    ".designer-library__item:not(.designer-library__item--added) .designer-library__add-btn"
  );
  await expect(page.locator(".designer-library__item")).toHaveCount(30);
  for (let index = 0; index < count; index += 1) {
    await addButtons.first().click();
  }
}

async function expectNoOverlapsAndInsideBox(page: Page) {
  const result = await page.locator(".hamper-canvas").evaluate((canvas) => {
    const canvasRect = canvas.getBoundingClientRect();
    // Products may sit anywhere in the visible interior (back wall + floor),
    // so bound-check against the canvas with a small inset for the rim/lip.
    const rimH = canvasRect.height * 0.09;
    const lipH = canvasRect.height * 0.05;
    const sideW = canvasRect.width * 0.06;
    const interiorBounds = {
      left: canvasRect.left + sideW,
      right: canvasRect.right - sideW,
      top: canvasRect.top + rimH,
      bottom: canvasRect.bottom - lipH,
    };
    const boxes = Array.from(canvas.querySelectorAll<HTMLElement>(".hamper-product"))
      .map((product) => product.getBoundingClientRect());
    const depths = Array.from(canvas.querySelectorAll<HTMLElement>(".hamper-product"))
      .map((product) => parseFloat(product.style.top));
    const inside = boxes.every((box) =>
      box.left >= interiorBounds.left - 2 &&
      box.right <= interiorBounds.right + 2 &&
      box.top >= interiorBounds.top - 2 &&
      box.bottom <= interiorBounds.bottom + 2
    );
    const overlaps = boxes.some((left, index) =>
      boxes.slice(index + 1).some((right) =>
        left.left < right.right &&
        left.right > right.left &&
        left.top < right.bottom &&
        left.bottom > right.top
      )
    );
    return {
      inside,
      overlaps,
      verticalSpread: Math.max(...depths) - Math.min(...depths),
      canvasAspectRatio: canvasRect.width / canvasRect.height,
    };
  });
  expect(result).not.toBeNull();
  expect(result?.inside).toBe(true);
  expect(result?.overlaps).toBe(false);
  return result!;
}

test("designer arranges real catalogue products, preserves manual positions, and saves verified pricing inputs", async ({ page }) => {
  test.setTimeout(150_000);
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") pageErrors.push(message.text());
  });

  await submitRequirements(page);
  await page.locator(".hamper-option").first()
    .getByRole("button", { name: "Select this hamper" }).click();
  await page.evaluate(() => {
    const flow = JSON.parse(window.sessionStorage.getItem("velora-recommendation-flow") || "null");
    if (flow?.selectedHamper) {
      flow.selectedHamper.option.selected_products = [];
      flow.selectedHamper.option.selected_product_ids = [];
      flow.selectedHamper.productQuantities = [];
      window.sessionStorage.setItem("velora-recommendation-flow", JSON.stringify(flow));
    }
  });
  await page.getByRole("button", { name: "Continue to customise" }).click();
  await expect(page).toHaveURL(/\/create\/designer$/);
  await expect(page.locator(".hamper-product")).toHaveCount(0);

  const ratios: number[] = [];
  const screenshots = [
    { count: 2, path: "screenshots/stage5/designer-2-products.png" },
    { count: 4, path: "screenshots/stage5/designer-4-products.png" },
    { count: 8, path: "screenshots/stage5/designer-8-products.png" },
    { count: 12, path: "screenshots/stage5/designer-12-products.png" },
  ];
  let added = 0;
  for (const capture of screenshots) {
    await addCatalogueProducts(page, capture.count - added);
    added = capture.count;
    await expect(page.locator(".hamper-product")).toHaveCount(capture.count);
    const layout = await expectNoOverlapsAndInsideBox(page);
    ratios.push(layout.canvasAspectRatio);
    if (capture.count >= 4) {
      expect(layout.verticalSpread).toBeGreaterThan(0.20);
    }
    if (capture.count === 2 || capture.count === 4 || capture.count === 8 || capture.count === 12) {
      await page.locator(".designer-centre").screenshot({ path: capture.path });
    }

    if (capture.count === 4) {
      const firstProduct = page.locator(".hamper-product").first();
      const initialPosition = await firstProduct.evaluate((element) => ({
        left: (element as HTMLElement).style.left,
        top: (element as HTMLElement).style.top,
      }));
      const productTitle = await firstProduct.getAttribute("title");
      const box = await firstProduct.boundingBox();
      expect(box).not.toBeNull();
      await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
      await page.mouse.down();
      await page.mouse.move(box!.x + box!.width / 2 + 35, box!.y + box!.height / 2 + 20, { steps: 5 });
      await page.mouse.up();
      await expect.poll(() =>
        firstProduct.evaluate((element) => (element as HTMLElement).style.left)
      ).not.toBe(initialPosition.left);

      const movedPosition = await firstProduct.evaluate((element) => ({
        left: (element as HTMLElement).style.left,
        top: (element as HTMLElement).style.top,
      }));
      await page.mouse.move(0, 0);
      await page.locator(".designer-centre").screenshot({
        path: "screenshots/stage5/designer-rearranged.png",
      });

      await addCatalogueProducts(page, 1);
      const manuallyPlacedProduct = page.getByTitle(productTitle!, { exact: true });
      await expect(manuallyPlacedProduct).toHaveCount(1);
      await expect(manuallyPlacedProduct).toHaveAttribute("style", new RegExp(
        `left:\\s*${parseFloat(movedPosition.left)}%;\\s*top:\\s*${parseFloat(movedPosition.top)}%`
      ));
      await expectNoOverlapsAndInsideBox(page);
      await page.getByRole("button", { name: "Reset arrangement" }).click();
      await page.getByRole("button", { name: "Reset positions" }).click();
      await expectNoOverlapsAndInsideBox(page);
      await page.locator(".designer-controls__remove-btn").last().click();
      await expect(page.locator(".hamper-product")).toHaveCount(4);
    }
  }

  expect(ratios.slice(0, 3).every((ratio) => ratio === 4 / 3)).toBe(true);
  expect(ratios[3]).toBe(1);

  const imageMetrics = await page.locator(".hamper-product img").evaluateAll((images) =>
    images.map((image) => {
      const element = image as HTMLImageElement;
      const sample = document.createElement("canvas");
      sample.width = 64;
      sample.height = 64;
      const context = sample.getContext("2d");
      if (!context) throw new Error("Could not inspect product cutout transparency");
      context.drawImage(element, 0, 0, sample.width, sample.height);
      const pixels = context.getImageData(0, 0, sample.width, sample.height).data;
      const imagePath = new URL(element.currentSrc).pathname;
      let backgroundSampleAlpha: number | null = null;
      if (imagePath.endsWith("/cutouts/KOT003.png")) {
        const sourceCanvas = document.createElement("canvas");
        sourceCanvas.width = element.naturalWidth;
        sourceCanvas.height = element.naturalHeight;
        const sourceContext = sourceCanvas.getContext("2d");
        if (!sourceContext) throw new Error("Could not inspect the KOT003 cutout background");
        sourceContext.drawImage(element, 0, 0);
        backgroundSampleAlpha = sourceContext.getImageData(
          Math.round(element.naturalWidth * 0.27),
          Math.round(element.naturalHeight * 0.5),
          1,
          1
        ).data[3];
      }
      let minX = sample.width;
      let maxX = -1;
      let minY = sample.height;
      let maxY = -1;
      for (let y = 0; y < sample.height; y += 1) {
        for (let x = 0; x < sample.width; x += 1) {
          if (pixels[(y * sample.width + x) * 4 + 3] > 16) {
            minX = Math.min(minX, x);
            maxX = Math.max(maxX, x);
            minY = Math.min(minY, y);
            maxY = Math.max(maxY, y);
          }
        }
      }
      return {
        complete: element.complete,
        naturalWidth: element.naturalWidth,
        naturalHeight: element.naturalHeight,
        objectFit: getComputedStyle(element).objectFit,
        isCutout: imagePath.startsWith("/cutouts/"),
        transparentCornerAlpha: [
          pixels[3],
          pixels[(sample.width - 1) * 4 + 3],
          pixels[((sample.height - 1) * sample.width) * 4 + 3],
          pixels[(sample.height * sample.width - 1) * 4 + 3],
        ],
        foregroundAspectRatio: (maxX - minX + 1) / (maxY - minY + 1),
        backgroundSampleAlpha,
        wrapperBackground: getComputedStyle(element.parentElement!).backgroundColor,
        wrapperImage: getComputedStyle(element.parentElement!).backgroundImage,
        wrapperBefore: getComputedStyle(element.parentElement!, "::before").content,
        wrapperAfter: getComputedStyle(element.parentElement!, "::after").content,
      };
    })
  );
  expect(imageMetrics.every((image) => image.complete && image.naturalWidth > 0)).toBe(true);
  expect(imageMetrics.every((image) => image.objectFit === "contain")).toBe(true);
  expect(imageMetrics.every((image) => image.isCutout)).toBe(true);
  expect(imageMetrics.every((image) => image.transparentCornerAlpha.every((alpha) => alpha === 0))).toBe(true);
  expect(imageMetrics.find((image) => image.backgroundSampleAlpha !== null)?.backgroundSampleAlpha)
    .toBe(0);
  expect(imageMetrics.every((image) =>
    image.wrapperBackground === "rgba(0, 0, 0, 0)" &&
    image.wrapperImage === "none" &&
    image.wrapperBefore === "none" &&
    image.wrapperAfter === "none"
  )).toBe(true);
  expect(new Set(imageMetrics.map((image) => Math.round(image.foregroundAspectRatio * 100))).size)
    .toBeGreaterThan(1);

  const depthLayers = await page.locator(".hamper-product").evaluateAll((products) =>
    products.map((product) => ({
      y: parseFloat((product as HTMLElement).style.top),
      zIndex: Number(getComputedStyle(product).zIndex),
    }))
  );
  depthLayers.forEach((backProduct, index) => {
    depthLayers.slice(index + 1).forEach((frontProduct) => {
      if (backProduct.y < frontProduct.y) {
        expect(backProduct.zIndex).toBeLessThanOrEqual(frontProduct.zIndex);
      }
    });
  });

  const savedState = await page.evaluate(() => JSON.parse(
    window.sessionStorage.getItem("velora-designer-state") || "null"
  ));
  const expectedSubtotal = savedState.products.reduce(
    (sum: number, product: { listed_sale_price_inr: number; quantity_per_hamper: number }) =>
      sum + product.listed_sale_price_inr * product.quantity_per_hamper,
    0
  );
  const priceRows = page.locator(".designer-controls__budget-dl > div");
  expect(Number((await priceRows.nth(0).locator("dd").innerText()).replace(/[^\d]/g, "")))
    .toBe(expectedSubtotal);
  expect(Number((await priceRows.nth(2).locator("dd").innerText()).replace(/[^\d]/g, "")))
    .toBe(Math.abs(savedState.budgetPerPerson - expectedSubtotal));
  expect(Number((await priceRows.last().locator("dd").innerText()).replace(/[^\d]/g, "")))
    .toBe(expectedSubtotal * savedState.recipientCount);

  const saveResponsePromise = page.waitForResponse((response) =>
    response.url().endsWith("/api/v1/hampers") &&
    response.request().method() === "POST"
  );
  await page.getByRole("button", { name: "Save hamper" }).click();
  await page.getByLabel("Hamper name").fill("Playwright hamper");
  await page.locator("dialog").getByRole("button", { name: "Save Hamper" }).click();
  const saveResponse = await saveResponsePromise;
  expect(saveResponse.status()).toBe(401);
  const savePayload = saveResponse.request().postDataJSON();
  expect(savePayload.selected_products).toEqual(savedState.products.map(
    (product: { product_id: string }) => product.product_id
  ));
  expect(savePayload.product_quantities).toEqual(savedState.products.map(
    (product: { product_id: string; quantity_per_hamper: number }) => ({
      product_id: product.product_id,
      quantity_per_hamper: product.quantity_per_hamper,
    })
  ));
  expect(savePayload).not.toHaveProperty("packaging_cost_inr");
  expect(savePayload).not.toHaveProperty("customisation_cost_inr");
  expect(savePayload).not.toHaveProperty("gst_percent");
  await expect(page.getByText(/Could not save hamper:.*Authentication required/)).toBeVisible();
  await expect(page.locator(".hamper-product")).toHaveCount(12);
  await page.locator("dialog").getByRole("button", { name: "Close dialog" }).click();
  await page.getByRole("button", { name: "Dismiss notification" }).click();

  await page.reload();
  await expect(page.locator(".hamper-product")).toHaveCount(12);
  const restoredState = await page.evaluate(() => JSON.parse(
    window.sessionStorage.getItem("velora-designer-state") || "null"
  ));
  expect(restoredState.products.map((product: {
    product_id: string;
    quantity_per_hamper: number;
    pos_x: number;
    pos_y: number;
  }) => ({
    product_id: product.product_id,
    quantity_per_hamper: product.quantity_per_hamper,
    pos_x: product.pos_x,
    pos_y: product.pos_y,
  }))).toEqual(savedState.products.map((product: {
    product_id: string;
    quantity_per_hamper: number;
    pos_x: number;
    pos_y: number;
  }) => ({
    product_id: product.product_id,
    quantity_per_hamper: product.quantity_per_hamper,
    pos_x: product.pos_x,
    pos_y: product.pos_y,
  })));

  await page.setViewportSize({ width: 390, height: 844 });
  await expectNoOverlapsAndInsideBox(page);
  const viewportWidth = await page.evaluate(() => document.documentElement.clientWidth);
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth).toBeLessThanOrEqual(viewportWidth);
  await page.screenshot({
    path: "screenshots/stage5/designer-mobile.png",
    fullPage: true,
  });
  expect(pageErrors.filter((message) =>
    !message.includes("status of 401 (Unauthorized)")
  )).toEqual([]);
});
