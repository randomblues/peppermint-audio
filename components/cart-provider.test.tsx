import { StrictMode } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CartProvider, useCart } from "./cart-provider";
import { CartView } from "./cart-view";
import { BookingForm } from "./booking-form";
import { EquipmentOptionPrice } from "./equipment-option-price";
import { equipmentCatalog } from "@/lib/site-content";

vi.mock("@/lib/date-utils", () => ({ getMelbourneToday: () => "2026-10-09" }));

const datesKey = "peppermint-audio-hire-dates";
const cartItems = [
  { id: "package:standard-party-events", name: "Standard Party & Events Package", kind: "package", price: 125, quantity: 1 },
  { id: "equipment:bose-s1-pro:Single speaker", name: "Bose S1 Pro", kind: "equipment", price: 55, quantity: 2 },
];

function HireDatesControls() {
  const { hireDates, setHireDates, clearCart } = useCart();
  return (
    <>
      <output>{JSON.stringify(hireDates)}</output>
      <button onClick={() => setHireDates({ pickupDate: "2026-10-20", dropoffDate: "2026-10-23" })}>Set dates</button>
      <button onClick={clearCart}>Clear selection</button>
    </>
  );
}

afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

describe("CartProvider hire dates", () => {
  it("keeps quantity controls within the persisted and booking validation limit", () => {
    localStorage.setItem("peppermint-audio-cart", JSON.stringify([{ ...cartItems[0], quantity: 100 }]));
    render(<CartProvider><CartView /></CartProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Increase quantity for Standard Party & Events Package" }));
    expect(screen.getByLabelText("Quantity for Standard Party & Events Package")).toHaveTextContent("100");
    expect(JSON.parse(localStorage.getItem("peppermint-audio-cart")!)[0].quantity).toBe(100);
  });

  it.each([
    "null", "{}", "42", "not-json", '[null]',
    JSON.stringify([{ ...cartItems[0], quantity: -1 }]),
    JSON.stringify([{ ...cartItems[0], price: "160" }]),
  ])("recovers from malformed saved cart data without crashing: %s", async (stored) => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    localStorage.setItem("peppermint-audio-cart", stored);
    render(<StrictMode><CartProvider><CartView /></CartProvider></StrictMode>);
    expect(screen.getByText("Your cart is empty")).toBeInTheDocument();
    expect(warning).toHaveBeenCalled();
    await waitFor(() => expect(JSON.parse(localStorage.getItem("peppermint-audio-cart")!)).toEqual([]));
  });

  it("restores and persists a single hire range under Strict Mode", async () => {
    const dates = { pickupDate: "2026-10-20", dropoffDate: "2026-10-23" };
    localStorage.setItem(datesKey, JSON.stringify(dates));
    render(<StrictMode><CartProvider><HireDatesControls /></CartProvider></StrictMode>);
    expect(screen.getByRole("status")).toHaveTextContent(JSON.stringify(dates));
    expect(JSON.parse(localStorage.getItem(datesKey)!)).toEqual(dates);
    fireEvent.click(screen.getByRole("button", { name: "Clear selection" }));
    await waitFor(() => expect(JSON.parse(localStorage.getItem(datesKey)!)).toEqual({ pickupDate: "", dropoffDate: "" }));
  });

  it.each([
    '{"pickupDate":"2026-02-30","dropoffDate":"2026-03-01"}',
    '{"pickupDate":"2026-10-23","dropoffDate":"2026-10-20"}',
    '{"pickupDate":42,"dropoffDate":null}',
    'not-json',
  ])("reports invalid stored dates and requires a fresh selection: %s", (stored) => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    localStorage.setItem(datesKey, stored);
    render(<CartProvider><HireDatesControls /></CartProvider>);
    expect(warning).toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent('{"pickupDate":"","dropoffDate":""}');
  });

  it("updates the full cart total live and carries the range into booking", async () => {
    localStorage.setItem("peppermint-audio-cart", JSON.stringify(cartItems));
    localStorage.setItem(datesKey, JSON.stringify({ pickupDate: "2026-10-20", dropoffDate: "2026-10-21" }));
    const { rerender } = render(<CartProvider><CartView /></CartProvider>);
    expect(screen.getByText("$235.00")).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("End date"));
    fireEvent.click(screen.getByRole("button", { name: "23/10/2026" }));
    expect(screen.getByText("$470.00")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Increase quantity for Standard Party & Events Package" }));
    expect(screen.getByText("$720.00")).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(datesKey)!)).toEqual({ pickupDate: "2026-10-20", dropoffDate: "2026-10-23" });

    localStorage.setItem("peppermint-audio-booking-draft", JSON.stringify({
      firstName: "Alex", lastName: "Smith", email: "alex@example.com", mobile: "0412345678",
      eventType: "Party", eventAddress: "1 Example Street", pickupTime: "10:00", dropoffTime: "12:00",
    }));
    rerender(<CartProvider><BookingForm /></CartProvider>);
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      if (String(input) === "/api/phone-verification") {
        const request = JSON.parse(String(init?.body)) as { action: string };
        return new Response(JSON.stringify(request.action === "send"
          ? { challengeToken: "v".repeat(43) }
          : { verified: true }), { status: 200 });
      }
      return new Response(JSON.stringify({ bookingReference: "PA-QA" }), { status: 200 });
    });
    fireEvent.click(screen.getByRole("button", { name: "Send verification code" }));
    await screen.findByRole("dialog", { name: "Confirm your mobile number" });
    fireEvent.click(screen.getByRole("button", { name: "Send code now" }));
    await screen.findByLabelText("Verification code");
    fireEvent.change(screen.getByLabelText("Verification code"), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Verify number" }));
    await screen.findByText("Mobile number verified.");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText(/Pickup: 20 October 2026/)).toBeInTheDocument();
    expect(screen.getByText("$720.00")).toBeInTheDocument();
    expect(screen.queryByLabelText("Pickup date")).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Pickup time" })).toHaveValue("10:00");

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.drop(screen.getByTestId("photo-id-dropzone"), {
      dataTransfer: { files: [new File(["front"], "front.png", { type: "image/png" }), new File(["back"], "back.png", { type: "image/png" })] },
    });
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Submit a Booking Request" }));
    await waitFor(() => expect(fetchMock.mock.calls.filter(([url]) => String(url) === "/api/booking")).toHaveLength(1));
    const request = fetchMock.mock.calls.find(([url]) => String(url) === "/api/booking")?.[1]?.body;
    expect(request).toBeInstanceOf(FormData);
    if (!(request instanceof FormData)) throw new Error("Expected multipart booking request.");
    expect(request.get("pickupDate")).toBe("2026-10-20");
    expect(request.get("dropoffDate")).toBe("2026-10-23");
    expect(request.get("pickupTime")).toBe("10:00");
    expect(request.get("dropoffTime")).toBe("12:00");
    expect(JSON.parse(String(request.get("hireLineItems")))).toHaveLength(2);
    await screen.findByText("Thanks — we have received your request");
    expect(JSON.parse(localStorage.getItem(datesKey)!)).toEqual({ pickupDate: "", dropoffDate: "" });
  });
});

describe("package prices for party extras", () => {
  const smoke = { id: "equipment:beamz-s1500:Single smoke machine", name: "BeamZ S1500 Smoke Machine", kind: "equipment", option: "Single smoke machine", price: 60, quantity: 2 };
  const smokeOption = equipmentCatalog.find((item) => item.slug === "beamz-s1500")!.options[0];

  it("drops saved items that are no longer offered", async () => {
    localStorage.setItem("peppermint-audio-cart", JSON.stringify([
      cartItems[1],
      { id: "equipment:yamaha-dxr15:Pair (2 speakers)", name: "Yamaha DXR15 PA Speaker", kind: "equipment", option: "Pair (2 speakers)", price: 135, quantity: 1 },
    ]));
    render(<CartProvider><CartView /></CartProvider>);
    expect(await screen.findByText("Bose S1 Pro")).toBeInTheDocument();
    expect(screen.queryByText("Yamaha DXR15 PA Speaker")).not.toBeInTheDocument();
    await waitFor(() => expect(JSON.parse(localStorage.getItem("peppermint-audio-cart")!)).toEqual([cartItems[1]]));
  });

  it("shows current catalogue prices for items saved at an older price", () => {
    localStorage.setItem("peppermint-audio-cart", JSON.stringify([{ ...cartItems[0], price: 160 }]));
    render(<CartProvider><CartView /></CartProvider>);
    expect(screen.getByText("$125 each / night")).toBeInTheDocument();
  });

  it("shows the crossed-out standard price and discounts every unit while a package is in the cart", async () => {
    localStorage.setItem("peppermint-audio-cart", JSON.stringify([cartItems[0], smoke]));
    localStorage.setItem(datesKey, JSON.stringify({ pickupDate: "2026-10-20", dropoffDate: "2026-10-21" }));
    render(<CartProvider><CartView /><EquipmentOptionPrice option={smokeOption} /></CartProvider>);
    expect(screen.getAllByLabelText("Was $60")).toHaveLength(2);
    expect(screen.getByText(/\$45 each \/ night/)).toBeInTheDocument();
    expect(screen.getByText("$215.00")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[0]);
    expect(await screen.findByText("$60 each / night")).toBeInTheDocument();
    expect(screen.queryByLabelText("Was $60")).not.toBeInTheDocument();
    expect(screen.getByText("$45 with any package")).toBeInTheDocument();
    expect(screen.getByText("$120.00")).toBeInTheDocument();
  });
});
