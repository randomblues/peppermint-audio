import { expect, test } from "@playwright/test";

import { business, packageTiers } from "../../lib/site-content";

for (const width of [360, 390, 412, 540, 768, 1024, 1280, 1920]) {
  test(`reimagined homepage is usable at ${width}px`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium");
    await page.setViewportSize({ width, height: 900 });
    await page.addInitScript(() => window.sessionStorage.setItem("booked-out-notice-dismissed", "1"));
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    await page.goto("/");
    // Keep the development-only badge out of product screenshots and mobile controls.
    await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
    await expect(page.getByRole("heading", { level: 1, name: business.heroHeading })).toBeVisible();
    const supportingText = page.getByText(business.heroSupportingText, { exact: true });
    await expect(supportingText).toBeVisible();
    expect(await supportingText.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    const setup = page.getByAltText("Microphones and a PA speaker set up on an outdoor stage");
    if (width >= 1024) {
      await expect(setup).toBeVisible();
      await expect.poll(() => setup.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    } else {
      await expect(setup).toBeHidden();
      await expect(setup.locator("..")).toHaveCSS("display", "none");
    }
    await expect(page.getByRole("group", { name: "Equipment available" })).toHaveCount(0);
    await page.evaluate(() => document.fonts.ready);
    await page.getByRole("region", { name: "Customer reviews", exact: true }).hover();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: testInfo.outputPath(`home-${width}.png`), fullPage: true });
    await page.getByRole("region", { name: business.heroHeading }).screenshot({
      path: testInfo.outputPath(`home-${width}-hero.png`),
    });

    const layout = await page.locator("main").evaluate((element) => ({
      documentWidth: document.documentElement.scrollWidth,
      viewportWidth: window.innerWidth,
      clipped: Array.from(element.querySelectorAll("h1, h2, h3, p, a, button"))
        .filter((item) => item.checkVisibility())
        .filter((item) => !item.closest('section[aria-labelledby="packages-heading"], section[aria-labelledby="reviews-heading"]'))
        .filter((item) => {
          const box = item.getBoundingClientRect();
          return box.left < -1 || box.right > window.innerWidth + 1;
        })
        .map((item) => item.textContent),
    }));
    expect(layout.documentWidth).toBeLessThanOrEqual(layout.viewportWidth);
    expect(layout.clipped).toEqual([]);
    await expect(page.getByRole("link", { name: "View packages" })).toHaveAttribute("href", "/packages");
    await expect(page.getByRole("region", { name: business.heroHeading }).locator('a[href="tel:0452316823"]')).toBeVisible();
    await expect(page.getByText("Only need a few items?", { exact: true })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "A few questions before the party" })).toHaveAttribute("href", "/faq");

    const packages = page.getByRole("region", { name: "Explore our sound packages." });
    await expect(packages.getByText(/more included/)).toHaveCount(0);
    for (const inclusion of packageTiers[0].inclusions) {
      await expect(packages.getByText(`- ${inclusion}`, { exact: true }).first()).toBeVisible();
    }
    await packages.getByRole("button", { name: "Next package", exact: true }).click();
    await expect(packages.getByRole("button", { name: `Show ${packageTiers[1].name}`, exact: true })).toHaveAttribute("aria-current", "true");
    await packages.getByRole("button", { name: "Previous package", exact: true }).click();
    await expect(packages.getByRole("button", { name: "Previous package", exact: true })).toBeDisabled();
    await packages.getByRole("button", { name: "Add to cart", exact: true }).first().click();
    const dialog = page.getByRole("dialog", { name: "Add lights & smoke for less" });
    await expect(dialog).toBeVisible();
    await expect.poll(async () => {
      const box = await dialog.boundingBox();
      return box !== null && box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= 900;
    }).toBe(true);
    await expect(dialog).not.toHaveAttribute("data-starting-style");
    await dialog.evaluate(async (element) => {
      await Promise.all(element.getAnimations({ subtree: true }).map((animation) => animation.finished));
    });
    await page.screenshot({ path: testInfo.outputPath(`home-${width}-cart-dialog.png`) });
    await dialog.getByRole("button", { name: "Not now", exact: true }).click();
    await expect(dialog).not.toBeVisible();

    if (width < 768) {
      await page.getByRole("button", { name: "Open menu" }).click();
      const menu = page.getByRole("dialog", { name: "Peppermint Audio" });
      await expect(menu).toBeVisible();
      await expect.poll(async () => {
        const box = await menu.boundingBox();
        return box !== null && box.x >= 0 && box.x + box.width <= width;
      }).toBe(true);
      await menu.getByRole("button", { name: "Close", exact: true }).click();
      await expect(menu).not.toBeVisible();
    } else {
      await expect(page.locator("header").getByRole("navigation").getByRole("link", { name: "FAQ", exact: true })).toBeVisible();
    }

    await page.getByRole("link", { name: "View packages" }).click();
    await expect(page).toHaveURL(/\/packages$/);
    await page.goBack();
    await page.getByRole("link", { name: "Let's chat", exact: true }).click();
    await expect(page).toHaveURL(/\/contact$/);
    await expect(page.getByLabel("Name", { exact: true })).toBeVisible();
    expect(errors).toEqual([]);
  });
}
