import { expect, test } from "@playwright/test";

test("reports a completed deposit release separately from a failed email and retries only the email", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium");

  await page.goto("/admin/login", { waitUntil: "domcontentloaded" });
  const loginStatus = await page.evaluate(async () =>
    (await fetch("/api/dev/admin-login", { method: "POST" })).status,
  );
  test.skip(loginStatus !== 200, "A disposable local admin is required for protected UI validation.");

  const booking = {
    id: "00000000-0000-4000-8000-000000000002",
    first_name: "Test",
    last_name: "Deposit",
    email: "deposit-release@example.invalid",
    mobile: "0400000000",
    status: "confirmed",
    event_type: "Test event",
    pickup_date: "2026-12-10",
    dropoff_date: "2026-12-11",
    pickup_time: "10:00",
    dropoff_time: "18:00",
    created_at: new Date().toISOString(),
    hire_line_items: [],
    hire_amount_cents: 10000,
    security_deposit_cents: 10000,
    payment_method: "stripe_card_hold",
    hire_payment_status: "paid",
    deposit_payment_status: "authorized",
    stripe_deposit_payment_intent_id: "pi_test_deposit",
  };
  await page.route(/\/api\/admin\/bookings(?:\?|$)/, (route) =>
    route.fulfill({ json: { bookings: [booking] } }),
  );

  const actions: string[] = [];
  await page.route("**/api/admin/payments/manage-deposit", async (route) => {
    const request = route.request().postDataJSON() as { action: string };
    actions.push(request.action);
    await route.fulfill({
      json: request.action === "release"
        ? {
          ok: true,
          status: "released",
          emailStatus: "failed",
          message: "The deposit was released, but its email could not be sent. Retry the email separately.",
        }
        : { ok: true, status: "released", emailStatus: "sent", emailId: "test-email" },
    });
  });

  await page.goto("/admin#bookings", { waitUntil: "domcontentloaded" });
  const bookingButton = page.getByRole("button", { name: /Test Deposit deposit-release@example\.invalid/ });
  await expect(bookingButton).toBeVisible();
  await bookingButton.click();

  const dialog = page.getByRole("dialog", { name: "Test Deposit" });
  await dialog.getByRole("button", { name: /^Payment/ }).click();
  await dialog.getByRole("button", { name: "Release deposit" }).click();

  await expect(dialog.getByText("The deposit is released. Sending this confirmation again won’t cancel or refund it a second time.")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Send / retry release email" })).toBeVisible();
  await expect(page.getByText(/email could not be sent/)).toBeVisible();

  await dialog.getByRole("button", { name: "Send / retry release email" }).click();
  await expect(page.getByText("Deposit release email sent, or it was already sent.")).toBeVisible();
  expect(actions).toEqual(["release", "retry_release_email"]);
});
