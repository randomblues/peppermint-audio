import { describe, expect, it } from "vitest";

import { applyPackagePricing, bookingHireTotalCents, catalogLineItemFromKey, customBookingLineItem, lineItemHireTotalCents, lineItemsForBooking, lineItemsFromCart, lineItemsTotalCents, parseBookingLineItems } from "./booking-line-items";

describe("nightly hire pricing", () => {
  const item = { ...catalogLineItemFromKey("package:speech-presentation-wireless")!, unitPriceCents: 10000 };

  it.each([[1, 10000], [2, 15000], [3, 20000], [4, 25000], [7, 40000]])(
    "charges %i nights without compounding the discount",
    (nights, expected) => expect(lineItemHireTotalCents(item, nights)).toBe(expected),
  );

  it("applies the same multiplier to packages, equipment and add-ons, including quantities", () => {
    for (const key of ["package:speech-presentation-wireless", "equipment:bose-s1-pro:Single speaker", "addon:wireless-microphones"]) {
      const selected = catalogLineItemFromKey(key)!;
      expect(selected).not.toBeNull();
      expect(lineItemHireTotalCents({ ...selected, quantity: 2 }, 3)).toBe(selected.unitPriceCents * 4);
    }
  });

  it("keeps custom service charges flat and rounds fractional cents per unit", () => {
    const oddRate = { ...item, unitPriceCents: 101, quantity: 3 };
    expect(lineItemHireTotalCents(oddRate, 2)).toBe(456);
    expect(lineItemsTotalCents([item, customBookingLineItem("Delivery", 5000)], 3)).toBe(25000);
  });

  it("counts overnights with a same-day minimum and ignores DST changes", () => {
    expect(bookingHireTotalCents([item], "2026-10-09", "2026-10-09")).toBe(10000);
    expect(bookingHireTotalCents([item], "2026-10-09", "2026-10-11")).toBe(15000);
    expect(bookingHireTotalCents([item], "2026-10-03", "2026-10-05")).toBe(15000);
    expect(bookingHireTotalCents([item], "2026-12-31", "2027-01-03")).toBe(20000);
  });

  it("rejects invalid dates and durations instead of producing a plausible price", () => {
    expect(() => bookingHireTotalCents([item], "2026-02-30", "2026-03-02")).toThrow("dates are invalid");
    expect(() => bookingHireTotalCents([item], "", "")).toThrow("dates are invalid");
    expect(() => bookingHireTotalCents([item], "2026-10-11", "2026-10-09")).toThrow("dates are invalid");
    for (const nights of [0, -1, 1.5, Number.NaN]) {
      expect(() => lineItemHireTotalCents(item, nights)).toThrow("whole night");
    }
  });

  it("preserves agreed prices and names when reading stored bookings", () => {
    const agreed = { ...item, name: "Agreed package", unitPriceCents: 12345, quantity: 2 };
    expect(lineItemsForBooking({ hire_line_items: [agreed] })).toEqual([agreed]);
    const intake = parseBookingLineItems([agreed]);
    expect(intake.items?.[0].unitPriceCents).toBe(catalogLineItemFromKey(agreed.catalogKey!)!.unitPriceCents);
  });

  it("no longer accepts the retired pair speaker options for new hire items", () => {
    expect(catalogLineItemFromKey("equipment:bose-s1-pro:Pair (2 speakers)")).toBeNull();
    expect(parseBookingLineItems([{
      id: "equipment:yamaha-dxr15:Pair (2 speakers)",
      kind: "equipment",
      catalogKey: "equipment:yamaha-dxr15:Pair (2 speakers)",
      name: "Yamaha DXR15 PA Speaker",
      option: "Pair (2 speakers)",
      quantity: 1,
      unitPriceCents: 13500,
    }])).toEqual({ error: "A selected package or product is no longer available." });
  });

  it("retains historical items that are no longer in the catalogue", () => {
    const retired = { ...item, id: "package:retired", catalogKey: "package:retired" };
    expect(lineItemsForBooking({ hire_line_items: [retired] })).toEqual([retired]);
    expect(parseBookingLineItems([retired])).toHaveProperty("error");
  });

  it("allows empty drafts but rejects malformed persisted hire items", () => {
    expect(lineItemsForBooking({})).toEqual([]);
    expect(lineItemsForBooking({ hire_line_items: [] })).toEqual([]);
    expect(() => lineItemsForBooking({ hire_line_items: [{ ...item, quantity: -1 }] })).toThrow("Stored hire items are invalid");
  });
});

describe("package pricing for party extras", () => {
  const smoke = "equipment:beamz-s1500:Single smoke machine";
  const parLight = "addon:party-light-par-can";
  const magikBar = "equipment:hire-party-lights-bar:Single item";
  const withQuantity = (key: string, quantity: number, unitPriceCents = 1) =>
    ({ ...catalogLineItemFromKey(key)!, quantity, unitPriceCents });

  it("charges the standard price when no package is hired", () => {
    const result = parseBookingLineItems([withQuantity(smoke, 1), withQuantity(magikBar, 2)]);
    expect(result).toEqual({
      items: [expect.objectContaining({ unitPriceCents: 6000 }), expect.objectContaining({ unitPriceCents: 3000, quantity: 2 })],
      totalCents: 12000,
    });
  });

  it("discounts every unit of each eligible item when the order includes any package", () => {
    const result = parseBookingLineItems([
      withQuantity("package:speech-presentation-wireless", 1),
      withQuantity(smoke, 2),
      withQuantity(parLight, 4),
      withQuantity(magikBar, 1),
      withQuantity("equipment:bose-s1-pro:Single speaker", 1),
    ]);
    expect(result).toEqual({
      items: [
        expect.objectContaining({ unitPriceCents: 6500 }),
        expect.objectContaining({ unitPriceCents: 4500, quantity: 2 }),
        expect.objectContaining({ unitPriceCents: 700, quantity: 4 }),
        expect.objectContaining({ unitPriceCents: 2000 }),
        expect.objectContaining({ unitPriceCents: catalogLineItemFromKey("equipment:bose-s1-pro:Single speaker")!.unitPriceCents }),
      ],
      totalCents: 6500 + 9000 + 2800 + 2000 + catalogLineItemFromKey("equipment:bose-s1-pro:Single speaker")!.unitPriceCents,
    });
  });

  it("restores the standard price when the package is removed", () => {
    const discounted = applyPackagePricing([withQuantity("package:standard-party-events", 1), withQuantity(smoke, 1)]);
    expect(applyPackagePricing(discounted.slice(1))).toEqual([expect.objectContaining({ unitPriceCents: 6000 })]);
  });

  it("applies the package price to cart selections", () => {
    const cart = JSON.stringify([
      { id: "package:big-celebration", quantity: 1 },
      { id: smoke, quantity: 3 },
    ]);
    expect(lineItemsFromCart(cart)).toEqual([
      expect.objectContaining({ unitPriceCents: 18500 }),
      expect.objectContaining({ unitPriceCents: 4500, quantity: 3 }),
    ]);
  });
});
