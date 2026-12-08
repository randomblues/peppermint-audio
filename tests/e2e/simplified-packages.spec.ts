import { expect, test } from "@playwright/test";

const widths = [360, 390, 412, 540, 768, 1024, 1280, 1920];
const receiver = "1 x Bluetooth Receiver – connect your phone wirelessly.";

test.describe("simplified packages", () => {
  for (const width of widths) {
    test(`packages, setup guide, mixer listing and package extras work at ${width}px`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== "chromium", "Viewport widths are set explicitly.");
      const consoleErrors: string[] = [];
      page.on("console", (message) => {
        if (message.type() === "error") consoleErrors.push(message.text());
      });
      await page.setViewportSize({ width, height: 900 });
      await page.addInitScript(() => window.sessionStorage.setItem("booked-out-notice-dismissed", "1"));

      const noOverflow = async () => {
        const { scrollWidth, clientWidth } = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
        }));
        expect(scrollWidth).toBeLessThanOrEqual(clientWidth + 1);
      };

      await page.goto("/packages?package=standard-party-events");
      const card = page.locator('[data-slot="tabs-content"]:visible [data-slot="card"]');
      await expect(card.getByText(`- ${receiver}`)).toBeVisible();
      await expect(card).not.toContainText(/mixer|microphone|xlr/i);
      await expect(card.getByText("- Power cables, plus complimentary extension leads.")).toBeVisible();
      await noOverflow();
      await page.screenshot({ caret: "initial", path: testInfo.outputPath(`packages-${width}.png`), fullPage: true });

      await page.goto("/get-started");
      await page.getByRole("button", { name: /Big Celebration/ }).click();
      await expect(page.getByText("Plug in the Bluetooth receiver and connect the cables as shown at pickup.").last()).toBeVisible();
      await expect(page.locator("main")).not.toContainText(/mixer|xlr|rca/i);
      await noOverflow();

      await page.goto("/equipment?category=speakers");
      await expect(page.getByText("Yamaha DXR15 PA Speaker").first()).toBeVisible();
      await expect(page.locator("main")).not.toContainText(/Pair \(2 speakers\)|stands included/i);
      await noOverflow();
      await page.screenshot({ caret: "initial", path: testInfo.outputPath(`speakers-${width}.png`), fullPage: true });

      await page.goto("/equipment/bose-s1-pro");
      await expect(page.getByText("Power cable included").first()).toBeVisible();
      await expect(page.locator("main")).not.toContainText(/Pair \(2 speakers\)|stands included/i);
      await noOverflow();

      await page.goto("/equipment?category=mixers");
      await expect(page.getByText("Behringer Xenyx 2-channel Mixer").first()).toBeVisible();
      await noOverflow();
      await page.screenshot({ caret: "initial", path: testInfo.outputPath(`mixers-${width}.png`), fullPage: true });

      await page.goto("/equipment?category=effects");
      await expect(page.getByText("$45 with any package").first()).toBeVisible();
      await noOverflow();

      await page.goto("/packages?package=standard-party-events");
      await card.getByRole("button", { name: "Add to cart" }).click();
      const dialog = page.getByRole("dialog", { name: "Add lights & smoke for less" });
      await expect(dialog).toBeVisible();
      await expect(dialog).not.toContainText(/microphone|PAR Can/i);
      await expect(dialog.getByRole("listitem")).toHaveCount(2);
      await expect(dialog.getByLabel("Was $60")).toBeVisible();
      await expect(dialog.getByLabel("Was $30")).toBeVisible();
      await expect(dialog.getByText("Save $15", { exact: true })).toBeVisible();
      const bundle = dialog.getByRole("button", { name: /^Add both/ });
      await expect(bundle).toBeVisible();
      await expect(dialog).not.toHaveAttribute("data-starting-style");
      await dialog.evaluate(async (element) => {
        await Promise.all(element.getAnimations({ subtree: true }).map((animation) => animation.finished));
      });
      const insideViewport = async () => {
        const box = await dialog.boundingBox();
        expect(box).not.toBeNull();
        expect(box!.x).toBeGreaterThanOrEqual(0);
        expect(box!.y).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width).toBeLessThanOrEqual(width + 1);
        expect(box!.y + box!.height).toBeLessThanOrEqual(901);
      };
      await insideViewport();
      for (const name of ["Party Bar Lights", "Smoke Machine"]) {
        const image = dialog.getByRole("img", { name });
        await expect(image).toBeVisible();
        await expect.poll(() => image.evaluate((element) => (element as HTMLImageElement).complete && (element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
        const clipped = await dialog.getByText(name, { exact: true }).evaluate((element) => element.scrollWidth > element.clientWidth);
        expect(clipped).toBe(false);
      }
      for (const button of await dialog.getByRole("button").all()) {
        const box = await button.boundingBox();
        expect(box).not.toBeNull();
        expect(box!.x).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width).toBeLessThanOrEqual(width + 1);
      }
      await page.screenshot({ caret: "initial", path: testInfo.outputPath(`package-extras-${width}.png`) });

      await dialog.getByRole("button", { name: "Add Smoke Machine for $45 a night" }).click();
      await expect(dialog.getByRole("group", { name: "Smoke Machine quantity controls" })).toBeVisible();
      await expect(dialog.getByText("You're saving $15 with your package.")).toBeVisible();
      await expect(bundle).toHaveCount(0);
      await insideViewport();
      await page.screenshot({ caret: "initial", path: testInfo.outputPath(`package-extras-added-${width}.png`) });
      await dialog.getByRole("button", { name: "Continue to checkout" }).click();

      await expect(page).toHaveURL(/\/cart$/);
      await expect(page.getByLabel("Was $60")).toBeVisible();
      await expect(page.getByText(/\$45 each \/ night/)).toBeVisible();
      await noOverflow();
      await page.screenshot({ caret: "initial", path: testInfo.outputPath(`cart-${width}.png`), fullPage: true });

      expect(consoleErrors).toEqual([]);
    });
  }
});
