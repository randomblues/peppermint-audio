"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, ChevronDown, Copy, CreditCard, Landmark, Plus, Send, Trash2, Unlock, WalletCards } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AdminErrorDialog } from "@/components/admin-error-dialog";
import type { BankTransferOption } from "@/lib/bank-transfer";
import { applyPackagePricing, catalogLineItemGroups, catalogLineItemOptions, customBookingLineItem, lineItemsForBooking, lineItemsTotalCents, type BookingLineItem } from "@/lib/booking-line-items";
import { hirePricing } from "@/lib/site-content";
import { formatAudCents, MAX_STRIPE_HIRE_DAYS, paymentMethodForRental, rentalDays, type PaymentMethod } from "@/lib/payment-flow";

type PaymentBooking = {
  id: string;
  pickup_date: string;
  deposit_hold_date?: string | null;
  dropoff_date?: string;
  status: string;
  hire_amount_cents?: number | null;
  security_deposit_cents?: number | null;
  gst_inclusive?: boolean | null;
  payment_method?: string | null;
  hire_payment_status?: string | null;
  deposit_payment_status?: string | null;
  payment_token?: string | null;
  deposit_captured_cents?: number | null;
  deposit_capture_before?: string | null;
  deposit_error?: string | null;
  invoice_number?: string | null;
  bank_transfer_option?: BankTransferOption | null;
  hire_line_items?: BookingLineItem[] | null;
};

type PaymentCollectionMode = "standard" | "bank_transfer" | "cash_on_pickup";

function bookingPaymentSettled(booking: PaymentBooking) {
  return ["paid", "succeeded", "captured", "bank_transfer_received"].includes(booking.hire_payment_status ?? "")
    || ["authorized", "captured", "bank_transfer_received"].includes(booking.deposit_payment_status ?? "");
}

async function submitPaymentUpdate(endpoint: string, body: Record<string, unknown>, method: "POST" | "PATCH" = "POST") {
  const response = await fetch(endpoint, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const raw = typeof response.text === "function"
    ? await response.text()
    : JSON.stringify(await response.json());
  let data: Record<string, unknown> = {};
  if (raw.trim()) {
    try {
      data = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      throw new Error(`Payment update failed (${response.status}): The server returned an invalid response.`);
    }
  }
  if (!raw.trim() && response.ok) {
    throw new Error("Payment update failed: The server returned an empty response.");
  }
  if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : `Payment update failed (HTTP ${response.status}).`);
  return data;
}

export function AdminHireItems({ booking, onChanged, onDirtyChange }: { booking: PaymentBooking; onChanged: (values: Partial<PaymentBooking>) => void; onDirtyChange?: (dirty: boolean) => void }) {
  const days = rentalDays(booking.pickup_date, booking.dropoff_date ?? booking.pickup_date);
  const [lineItems, setStoredLineItems] = useState<BookingLineItem[]>(() => lineItemsForBooking(booking));
  const setLineItems = (update: (current: BookingLineItem[]) => BookingLineItem[]) =>
    setStoredLineItems((current) => applyPackagePricing(update(current)));
  const [savedLineItems, setSavedLineItems] = useState<BookingLineItem[]>(() => lineItemsForBooking(booking));
  const [catalogSelection, setCatalogSelection] = useState("");
  const [customName, setCustomName] = useState("");
  const [customPrice, setCustomPrice] = useState("");
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const canEditLineItems = !bookingPaymentSettled(booking);
  const hireTotalCents = days === null ? 0 : lineItemsTotalCents(lineItems, days);
  const lineItemsChanged = JSON.stringify(lineItems) !== JSON.stringify(savedLineItems);

  useEffect(() => {
    onDirtyChange?.(lineItemsChanged);
  }, [lineItemsChanged, onDirtyChange]);

  async function saveLineItems() {
    if (!lineItems.length) {
      setError("Add at least one priced hire item before saving.");
      return;
    }
    setError("");
    setMessage("");
    setProcessing(true);
    try {
      await submitPaymentUpdate("/api/admin/payments/update-booking", {
        bookingId: booking.id,
        hireLineItems: lineItems,
        saveOnly: true,
      });
      setSavedLineItems(lineItems);
      onChanged({ hire_line_items: lineItems, hire_amount_cents: hireTotalCents });
      setMessage("Hire items saved to this booking.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Payment update failed.");
    } finally {
      setProcessing(false);
    }
  }

  function addCatalogItem() {
    const option = catalogLineItemOptions().find((entry) => entry.key === catalogSelection);
    if (!option) return;
    setLineItems((current) => {
      const existing = current.find((item) => item.id === option.item.id);
      return existing
        ? current.map((item) => item.id === existing.id ? { ...item, quantity: item.quantity + 1 } : item)
        : [...current, option.item];
    });
    setCatalogSelection("");
  }

  function addCustomItem() {
    const cents = Number.parseFloat(customPrice);
    if (!customName.trim() || !Number.isFinite(cents) || cents < 0) {
      setError("Enter a custom item name and a valid hire price.");
      return;
    }
    setLineItems((current) => [...current, customBookingLineItem(customName, Math.round(cents * 100))]);
    setCustomName("");
    setCustomPrice("");
    setError("");
  }

  return (
    <section aria-labelledby="hire-items-title" className="space-y-3 rounded-xl border p-4">
      <div>
        <h3 id="hire-items-title" className="text-sm font-semibold">Hire items</h3>
        <p className="mt-1 text-xs text-muted-foreground">{lineItemsChanged ? "Unsaved order changes." : "Current items saved to this booking."} {days === null ? "Invalid hire dates." : `${days} ${days === 1 ? "night" : "nights"}.`} {canEditLineItems ? "You can update the order here." : "This booking is paid or its deposit is active, so additional items need a separate booking."}</p>
      </div>
      <div className="space-y-2">
        {lineItems.length ? lineItems.map((item) => (
          <div key={item.id} className="grid min-w-0 gap-3 rounded-lg bg-muted/40 p-3 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center">
            <div className="min-w-0">
              <p className="break-words text-sm font-medium">{item.name}</p>
              {item.option ? <p className="text-xs text-muted-foreground">{item.option}</p> : null}
              <p className="text-xs text-muted-foreground">{formatAudCents(item.unitPriceCents)} each{item.kind === "custom" ? " (flat charge)" : " / night"}</p>
            </div>
            <div className="flex min-w-0 items-center justify-between gap-3 sm:contents">
              <div className="flex items-center gap-1">
                <Button type="button" size="sm" variant="outline" aria-label={`Decrease ${item.name} quantity`} disabled={!canEditLineItems || item.quantity <= 1} onClick={() => setLineItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, quantity: entry.quantity - 1 } : entry))}>−</Button>
                <span className="w-7 text-center text-sm tabular-nums">{item.quantity}</span>
                <Button type="button" size="sm" variant="outline" aria-label={`Increase ${item.name} quantity`} disabled={!canEditLineItems || item.quantity >= 100} onClick={() => setLineItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, quantity: entry.quantity + 1 } : entry))}>+</Button>
              </div>
              <Button type="button" size="sm" variant="ghost" className="shrink-0" aria-label={`Remove ${item.name}`} disabled={!canEditLineItems} onClick={() => setLineItems((current) => current.filter((entry) => entry.id !== item.id))}><Trash2 className="size-4" /></Button>
            </div>
          </div>
        )) : <p className="rounded-lg bg-muted/40 p-3 text-sm text-muted-foreground">No hire items added yet.</p>}
      </div>
      {canEditLineItems ? (
        <details className="group/add rounded-xl border bg-background/50">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3 py-2.5 text-sm font-medium [&::-webkit-details-marker]:hidden">
            <span className="flex items-center gap-2"><Plus className="size-4 text-primary transition-transform group-open/add:rotate-45" />Add items</span>
            <ChevronDown className="size-4 text-muted-foreground transition-transform group-open/add:rotate-180" />
          </summary>
          <div className="space-y-2 border-t p-3">
            <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
              <select aria-label="Add catalogue item" value={catalogSelection} onChange={(event) => setCatalogSelection(event.target.value)} className="h-10 min-w-0 w-full rounded-lg border bg-background px-3 text-sm">
                <option value="">Add a package or product...</option>
                {catalogLineItemGroups().map((group) => (
                  <optgroup key={group.label} label={group.label}>
                    {group.options.map((option) => <option key={option.key} value={option.key}>{option.label} · {option.detail} · {formatAudCents(option.item.unitPriceCents)} / night</option>)}
                  </optgroup>
                ))}
              </select>
              <Button type="button" variant="outline" className="w-full sm:w-auto" disabled={!catalogSelection} onClick={addCatalogItem}><Plus className="size-4" />Add item</Button>
            </div>
            <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_10rem_auto]">
              <input aria-label="Custom item name" value={customName} onChange={(event) => setCustomName(event.target.value)} className="h-10 min-w-0 w-full rounded-lg border bg-background px-3 text-sm" placeholder="Custom item name" />
              <input aria-label="Custom item hire price" inputMode="decimal" value={customPrice} onChange={(event) => setCustomPrice(event.target.value)} className="h-10 min-w-0 w-full rounded-lg border bg-background px-3 text-sm" placeholder="Hire price" />
              <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={addCustomItem}><Plus className="size-4" />Add custom</Button>
            </div>
          </div>
        </details>
      ) : null}
      <div className="flex items-center justify-between gap-3 border-t pt-3">
        <span className="text-sm text-muted-foreground">Hire total</span>
        <p aria-label="Hire items total" className="text-sm font-semibold">{days === null ? "Invalid dates" : formatAudCents(hireTotalCents)}</p>
      </div>
      {canEditLineItems && lineItemsChanged ? <Button type="button" className="w-full sm:w-auto" onClick={() => void saveLineItems()} disabled={processing}>Save</Button> : null}
      {error ? <p role="alert" className="rounded-lg border border-destructive/20 bg-destructive/5 p-3 text-sm text-destructive">{error}</p> : null}
      {message ? <p role="status" className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm text-primary">{message}</p> : null}
    </section>
  );
}

export function AdminPaymentPanel({ booking, onChanged, hireItemsDirty = false }: { booking: PaymentBooking; onChanged: (values: Partial<PaymentBooking>) => void; hireItemsDirty?: boolean }) {
  const dropoffDate = booking.dropoff_date ?? booking.pickup_date;
  const days = rentalDays(booking.pickup_date, dropoffDate);
  const recommendedMethod = days === null ? null : paymentMethodForRental(booking.pickup_date, dropoffDate);
  const existingMethod: PaymentCollectionMode | null = booking.payment_method === "stripe_card_hold"
    ? "standard"
    : booking.payment_method === "bank_transfer" || booking.payment_method === "cash_on_pickup"
      ? booking.payment_method
      : null;
  const recommendedCollectionMode: PaymentCollectionMode | null = recommendedMethod === "stripe_card_hold"
    ? "standard"
    : recommendedMethod;
  const paymentSettled = bookingPaymentSettled(booking);
  const canSelectStripe = !paymentSettled && days !== null && days <= MAX_STRIPE_HIRE_DAYS;
  const canSelectBankTransfer = !paymentSettled && days !== null;
  const [selectedMethod, setSelectedMethod] = useState<PaymentCollectionMode | null>(existingMethod ?? recommendedCollectionMode);
  const [depositAmount, setDepositAmount] = useState(booking.security_deposit_cents ? String(booking.security_deposit_cents / 100) : "200");
  const [gstInclusive, setGstInclusive] = useState(booking.gst_inclusive !== false);
  const [captureAmount, setCaptureAmount] = useState(booking.security_deposit_cents ? String(booking.security_deposit_cents / 100) : "");
  const [billToName, setBillToName] = useState("");
  const [billToEmail, setBillToEmail] = useState("");
  const [paymentUrl, setPaymentUrl] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [messageClosing, setMessageClosing] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);

  function showMessage(nextMessage: string) {
    setMessageClosing(false);
    setMessage(nextMessage);
  }

  function selectPaymentMethod(nextMethod: PaymentCollectionMode) {
    if (nextMethod !== "standard") setPaymentUrl("");
    setSelectedMethod(nextMethod);
  }

  useEffect(() => {
    if (!message) return;
    const closeTimer = window.setTimeout(() => setMessageClosing(true), 3500);
    const clearTimer = window.setTimeout(() => setMessage(""), 3900);
    return () => {
      window.clearTimeout(closeTimer);
      window.clearTimeout(clearTimer);
    };
  }, [message]);

  const existingPaymentUrl = useMemo(() => paymentUrl || (booking.payment_token && typeof window !== "undefined" ? `${window.location.origin}/pay/${booking.payment_token}` : ""), [booking.payment_token, paymentUrl]);
  const showExistingPaymentLink = Boolean(existingPaymentUrl && selectedMethod === "standard" && (existingMethod === "standard" || paymentUrl));
  const lineItems = lineItemsForBooking(booking);
  const hireTotalCents = days === null ? 0 : lineItemsTotalCents(lineItems, days);
  const depositAmountCents = Number.isFinite(Number(depositAmount)) ? Math.max(0, Math.round(Number(depositAmount) * 100)) : 0;
  const totalWithDepositCents = hireTotalCents + depositAmountCents;
  const hirePaymentState = booking.payment_method === "cash_on_pickup" && booking.hire_payment_status === "cash_due"
    ? "Cash due on pickup"
    : ["paid", "succeeded", "bank_transfer_received"].includes(booking.hire_payment_status ?? "")
      ? "Paid"
      : ["pending", "bank_transfer_pending"].includes(booking.hire_payment_status ?? "")
        ? booking.payment_method === "bank_transfer"
          ? "Bank transfer requested"
          : booking.payment_method === "stripe_card_hold"
            ? booking.bank_transfer_option === "both" ? "Standard request sent" : "Stripe payment requested"
            : booking.payment_method === "cash_on_pickup"
              ? "Cash payment requested"
              : "Payment requested"
        : ["", "unpaid"].includes(booking.hire_payment_status ?? "")
          ? "Not sent"
          : "Unpaid";

  async function submit(endpoint: string, body: Record<string, unknown>, method: "POST" | "PATCH" = "POST") {
    setError("");
    setMessage("");
    setProcessing(true);
    try {
      const response = await fetch(endpoint, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const raw = typeof response.text === "function"
        ? await response.text()
        : JSON.stringify(await response.json());
      let data: Record<string, unknown> = {};
      if (raw.trim()) {
        try {
          data = JSON.parse(raw) as Record<string, unknown>;
        } catch {
          throw new Error(`Payment update failed (${response.status}): The server returned an invalid response.`);
        }
      }
      if (!raw.trim() && response.ok) {
        throw new Error("Payment update failed: The server returned an empty response.");
      }
      if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : `Payment update failed (HTTP ${response.status}).`);
      return data;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Payment update failed.");
      return null;
    } finally {
      setProcessing(false);
    }
  }

  async function createPayment() {
    if (!selectedMethod) return;
    if (!lineItems.length) {
      setError("Add at least one priced hire item before creating an invoice.");
      return;
    }
    const paymentMethod: PaymentMethod = selectedMethod === "standard" ? "stripe_card_hold" : selectedMethod;
    const offersBankTransfer = selectedMethod === "standard" || selectedMethod === "bank_transfer";
    if (existingMethod) {
      const data = await submit("/api/admin/payments/update-booking", {
        bookingId: booking.id,
        paymentMethod,
        hireLineItems: lineItems,
        securityDepositAmount: depositAmount || "0",
        gstInclusive,
        ...(offersBankTransfer ? { bankTransferOption: "both" } : {}),
        ...(billToName.trim() ? { billToName: billToName.trim() } : {}),
        ...(billToEmail.trim() ? { billToEmail: billToEmail.trim() } : {}),
      });
      if (!data) return;
      if (typeof data.paymentUrl === "string") setPaymentUrl(data.paymentUrl);
      onChanged({
        hire_line_items: lineItems,
        hire_amount_cents: hireTotalCents,
        security_deposit_cents: typeof data.securityDepositCents === "number" ? data.securityDepositCents : Math.round(Number(depositAmount || "0") * 100),
        gst_inclusive: gstInclusive,
        payment_method: paymentMethod,
        bank_transfer_option: offersBankTransfer ? "both" : null,
        payment_token: typeof data.paymentUrl === "string" ? data.paymentUrl.split("/").pop() : null,
        hire_payment_status: paymentMethod === "bank_transfer" ? "bank_transfer_pending" : paymentMethod === "cash_on_pickup" ? "cash_due" : "pending",
        deposit_payment_status: paymentMethod === "bank_transfer" ? (Number(depositAmount || "0") > 0 ? "bank_transfer_pending" : "not_required") : paymentMethod === "cash_on_pickup" ? (Number(depositAmount || "0") > 0 ? "cash_due" : "not_required") : (Number(depositAmount || "0") > 0 ? "pending" : "not_required"),
      });
      showMessage(`Invoice sent using the current booking details and reference ${String(data.reference)}.`);
      return;
    }
    const endpoint = paymentMethod === "stripe_card_hold" ? "/api/admin/payments/create-checkout" : "/api/admin/payments/bank-transfer";
    const data = await submit(endpoint, {
      bookingId: booking.id,
      ...(paymentMethod === "cash_on_pickup" ? { paymentMethod: "cash_on_pickup" } : {}),
      securityDepositAmount: depositAmount || "0",
      gstInclusive,
      ...(offersBankTransfer ? { bankTransferOption: "both" } : {}),
      ...(billToName.trim() ? { billToName: billToName.trim() } : {}),
      ...(billToEmail.trim() ? { billToEmail: billToEmail.trim() } : {}),
    });
    if (!data) return;
    if (typeof data.paymentUrl === "string") setPaymentUrl(data.paymentUrl);
    const updatedPayment = {
      hire_amount_cents: hireTotalCents,
      security_deposit_cents: typeof data.securityDepositCents === "number" ? data.securityDepositCents : Math.round(Number(depositAmount || "0") * 100),
      gst_inclusive: gstInclusive,
      payment_method: paymentMethod,
      bank_transfer_option: offersBankTransfer ? "both" : booking.bank_transfer_option,
      payment_token: typeof data.paymentToken === "string" ? data.paymentToken : booking.payment_token,
      hire_payment_status: paymentMethod === "bank_transfer" ? "bank_transfer_pending" : paymentMethod === "cash_on_pickup" ? "cash_due" : "pending",
      deposit_payment_status: paymentMethod === "bank_transfer" ? (Number(depositAmount || "0") > 0 ? "bank_transfer_pending" : "not_required") : paymentMethod === "cash_on_pickup" ? (Number(depositAmount || "0") > 0 ? "cash_due" : "not_required") : (Number(depositAmount || "0") > 0 ? "pending" : "not_required"),
    };
    onChanged(updatedPayment);
    showMessage(selectedMethod === "standard" ? "Standard payment request sent with card and bank-transfer options."
      : selectedMethod === "bank_transfer" ? `Bank transfer recorded. Reference: ${String(data.reference)}`
        : `Cash-on-pickup invoice sent. Reference: ${String(data.reference)}`);
  }

  async function manageDeposit(action: "release" | "capture") {
    const data = await submit("/api/admin/payments/manage-deposit", { bookingId: booking.id, action, amount: captureAmount });
    if (!data) return;
    onChanged({
      deposit_payment_status: action === "release" ? "released" : "captured",
      deposit_captured_cents: action === "capture" ? Math.round(Number(captureAmount) * 100) : booking.deposit_captured_cents,
    });
    showMessage(action === "release"
      ? data.emailStatus === "failed"
        ? "Security-deposit authorisation released. The email could not be sent; use Send / retry release email below."
        : "Security-deposit authorisation released."
      : "Security-deposit amount captured.");
  }

  async function retryDepositReleaseEmail() {
    const data = await submit("/api/admin/payments/manage-deposit", {
      bookingId: booking.id,
      action: "retry_release_email",
    });
    if (data) showMessage("Deposit release email sent, or it was already sent.");
  }

  async function markBankTransferRefunded() {
    const data = await submit("/api/admin/payments/manage-deposit", { bookingId: booking.id, action: "bank_transfer_deposit_refunded" });
    if (!data) return;
    onChanged({
      deposit_payment_status: "bank_transfer_refunded",
    });
    showMessage("Bank-transfer deposit marked refunded.");
  }

  async function sendExistingInvoice() {
    const data = await submit("/api/admin/payments/send-invoice", {
      bookingId: booking.id,
      ...(selectedMethod === "standard" || selectedMethod === "bank_transfer" ? { bankTransferOption: "both" } : {}),
      ...(billToName.trim() ? { billToName: billToName.trim() } : {}),
      ...(billToEmail.trim() ? { billToEmail: billToEmail.trim() } : {}),
    });
    if (data) showMessage("Invoice sent using the current booking details.");
  }

  async function sendInvoice() {
    if (paymentSettled && booking.payment_method) {
      await sendExistingInvoice();
      return;
    }
    await createPayment();
  }

  async function copyLink() {
    if (!existingPaymentUrl || !navigator.clipboard) return;
    await navigator.clipboard.writeText(existingPaymentUrl);
    showMessage("Payment link copied.");
  }

  return (
      <Card className="overflow-hidden">
        <CardHeader className="p-0">
          <button type="button" className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-start gap-3 p-4 text-left transition-colors hover:bg-muted/40 sm:items-center sm:p-5" aria-expanded={paymentOpen} aria-controls={`booking-payment-content-${booking.id}`} onClick={() => setPaymentOpen((open) => !open)}>
            <span className="min-w-0">
              <CardTitle className="flex items-center gap-2 text-base"><CreditCard className="size-4 text-primary" />Payment</CardTitle>
              <span className="mt-1 block break-words text-sm font-normal text-muted-foreground">Collection method, invoices and deposit management.</span>
              <Badge variant="outline" className="mt-2 h-auto min-h-5 max-w-full whitespace-normal text-left leading-tight sm:hidden">{hirePaymentState}</Badge>
            </span>
            <span className="flex shrink-0 items-center gap-2">
              <Badge variant="outline" className="hidden h-auto min-h-5 max-w-40 whitespace-normal text-right leading-tight sm:inline-flex">{hirePaymentState}</Badge>
              <ChevronDown className={`size-4 shrink-0 text-muted-foreground transition-transform ${paymentOpen ? "rotate-180" : ""}`} />
            </span>
          </button>
        </CardHeader>
        {paymentOpen ? <CardContent id={`booking-payment-content-${booking.id}`} className="space-y-4 border-t p-4 sm:p-5">
        <div className="rounded-lg bg-muted/50 p-3 text-sm">
          <p className="flex items-center gap-2 font-medium">{selectedMethod === "bank_transfer" ? <Landmark className="size-4" /> : selectedMethod === "cash_on_pickup" ? <WalletCards className="size-4" /> : <CreditCard className="size-4" />}{days === null ? "Check booking dates" : selectedMethod === "bank_transfer" ? `Bank transfer · ${days} hire days` : selectedMethod === "cash_on_pickup" ? "Cash on pickup" : `Stripe · ${days} hire day${days === 1 ? "" : "s"}`}</p>
          <p className="mt-1 text-xs text-muted-foreground">{selectedMethod === "bank_transfer" ? "The invoice includes PayID and bank-account details only." : selectedMethod === "cash_on_pickup" ? "The invoice will state that hire and deposit payment are due in cash on the day of pickup. You can confirm the booking immediately." : "The invoice includes secure card checkout plus PayID and bank-account details. Card checkout is available for hires of 3 nights or less."}</p>
        </div>
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/20 p-3">
          <p className="text-sm font-medium">Payment status</p>
          <Badge variant="outline" className="max-w-full whitespace-normal border-primary/30 bg-primary/5 text-primary">{hirePaymentState}</Badge>
        </section>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Payment method</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            <label className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm ${selectedMethod === "standard" ? "border-primary bg-primary/5" : ""}`}>
              <input type="radio" name={`payment-method-${booking.id}`} value="standard" checked={selectedMethod === "standard"} disabled={!canSelectStripe} onChange={() => selectPaymentMethod("standard")} className="mt-1" />
              <span><span className="block font-medium">Standard</span><span className="block text-xs text-muted-foreground">Card or bank transfer. Available for hires of {MAX_STRIPE_HIRE_DAYS} nights or less.</span></span>
            </label>
            <label className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm ${selectedMethod === "bank_transfer" ? "border-primary bg-primary/5" : ""}`}>
              <input type="radio" name={`payment-method-${booking.id}`} value="bank_transfer" checked={selectedMethod === "bank_transfer"} disabled={!canSelectBankTransfer} onChange={() => selectPaymentMethod("bank_transfer")} className="mt-1" />
              <span><span className="block font-medium">Bank Transfer Only</span><span className="block text-xs text-muted-foreground">Pay by PayID or bank account. Any hire length.</span></span>
            </label>
            <label className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm ${selectedMethod === "cash_on_pickup" ? "border-primary bg-primary/5" : ""}`}>
              <input type="radio" name={`payment-method-${booking.id}`} value="cash_on_pickup" checked={selectedMethod === "cash_on_pickup"} disabled={!canSelectBankTransfer} onChange={() => selectPaymentMethod("cash_on_pickup")} className="mt-1" />
              <span><span className="block font-medium">Cash on Pickup</span><span className="block text-xs text-muted-foreground">Pay hire and deposit in cash on pickup.</span></span>
            </label>
          </div>
        </fieldset>
        <section aria-labelledby="payment-summary-title" className="space-y-3 rounded-lg border p-3">
          <h3 id="payment-summary-title" className="text-sm font-medium">Payment summary</h3>
          <p className="text-xs text-muted-foreground">{days === null ? "The booking dates are invalid." : `${days} ${days === 1 ? "night" : "nights"}. ${hirePricing.summary}`} Custom items are flat charges.</p>
          <label className="flex items-center justify-between gap-4 text-sm font-medium">
            <span>Security deposit (AUD)</span>
            <span className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted-foreground">$</span>
              <input aria-label="Security deposit amount" inputMode="decimal" value={depositAmount} onChange={(event) => { setDepositAmount(event.target.value); setCaptureAmount(event.target.value); }} className="h-10 w-32 rounded-lg border bg-background pl-7 pr-3 text-right font-normal" placeholder="100.00" />
            </span>
          </label>
          <div className="flex items-center justify-between border-t pt-3">
            <span className="text-sm font-medium">Total with deposit</span>
            <span className="text-lg font-semibold">{formatAudCents(totalWithDepositCents)}</span>
          </div>
        </section>
        <details className="rounded-lg border p-3">
          <summary className="cursor-pointer text-sm font-medium">Alternative Bill to details <span className="font-normal text-muted-foreground">(optional)</span></summary>
          <p className="mt-2 text-xs text-muted-foreground">Leave blank to use the booking contact. These details apply only to this payment request.</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-sm font-medium">Bill to name<input aria-label="Bill to name" value={billToName} onChange={(event) => setBillToName(event.target.value)} className="h-10 w-full rounded-lg border bg-background px-3 font-normal" placeholder="Company or alternate customer name" maxLength={200} /></label>
            <label className="space-y-1 text-sm font-medium">Bill to email<input aria-label="Bill to email" type="email" inputMode="email" value={billToEmail} onChange={(event) => setBillToEmail(event.target.value)} className="h-10 w-full rounded-lg border bg-background px-3 font-normal" placeholder="accounts@example.com" maxLength={254} /></label>
          </div>
        </details>
        <section className="space-y-3 rounded-2xl border bg-muted/20 p-4">
          <div className="flex items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Send className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold">Send payment request</h3>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">The customer will receive the selected payment instructions and the current hire total.</p>
            </div>
          </div>
          <label className="flex cursor-pointer items-center gap-2 border-t pt-3 text-xs text-muted-foreground transition-colors hover:text-foreground">
            <input aria-label="GST-inclusive hire cost" type="checkbox" checked={gstInclusive} onChange={(event) => setGstInclusive(event.target.checked)} className="size-3.5 accent-primary" />
            <span>GST Inclusive</span>
          </label>
          {hireItemsDirty ? <p className="text-xs text-muted-foreground">Save the hire-item changes above before sending an invoice.</p> : null}
          <Button className="h-10 w-full shadow-sm" onClick={() => void sendInvoice()} disabled={processing || hireItemsDirty || !["submitted", "confirmed"].includes(booking.status) || !selectedMethod || !hireTotalCents}><Send className="size-4" />Send invoice</Button>
          {showExistingPaymentLink ? <div className="rounded-xl border bg-background p-3 text-sm shadow-sm"><div className="flex items-center justify-between gap-3"><p className="font-medium">Customer payment link</p><Badge variant="outline">Active</Badge></div><p className="mt-2 break-all rounded-lg bg-muted/50 p-2 text-xs text-muted-foreground">{existingPaymentUrl}</p><div className="mt-3 flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => void copyLink()}><Copy className="size-3.5" />Copy link</Button><a href={existingPaymentUrl} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center rounded-lg border px-3 text-sm font-medium hover:bg-muted">Open link</a></div></div> : null}
        </section>
        {booking.deposit_payment_status === "authorized" ? <div className="space-y-3 rounded-lg border border-primary/20 bg-primary/5 p-3"><p className="flex items-center gap-2 text-sm font-medium text-primary"><CheckCircle2 className="size-4" />Deposit is authorised, not captured</p><label className="space-y-1 text-sm font-medium">Damage amount to capture (AUD)<input aria-label="Damage amount to capture" inputMode="decimal" value={captureAmount} onChange={(event) => setCaptureAmount(event.target.value)} className="h-10 w-full rounded-lg border bg-background px-3 font-normal" /></label><div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={processing} onClick={() => void manageDeposit("release")}><Unlock className="size-3.5" />Release deposit</Button><Button size="sm" variant="destructive" disabled={processing} onClick={() => void manageDeposit("capture")}>Capture damage amount</Button></div></div> : null}
        {booking.deposit_payment_status === "released" ? (
          <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
            <p className="text-sm text-muted-foreground">The deposit is released. Sending this confirmation again won’t cancel or refund it a second time.</p>
            <Button size="sm" variant="outline" disabled={processing} onClick={() => void retryDepositReleaseEmail()}>
              <Send className="size-3.5" />
              Send / retry release email
            </Button>
          </div>
        ) : null}
        {booking.deposit_payment_status === "scheduled" ? <p className="rounded-lg border bg-muted/30 p-3 text-sm">Deposit hold scheduled for {booking.deposit_hold_date ?? "pickup day"} at 7:00 am Melbourne time. A paid hire does not yet mean the deposit is secured.</p> : null}
        {booking.deposit_capture_before ? <p className="text-sm text-muted-foreground">Card hold expires: {new Date(booking.deposit_capture_before).toLocaleString("en-AU", { timeZone: "Australia/Melbourne" })} Melbourne time.</p> : null}
        {booking.deposit_error ? <p role="alert" className="rounded-lg border border-destructive/20 bg-destructive/5 p-3 text-sm text-destructive">{booking.deposit_error}</p> : null}
        {booking.payment_method === "bank_transfer" && booking.deposit_payment_status === "bank_transfer_received" ? (
          <section className="rounded-2xl border border-primary/20 bg-primary/5 p-4">
            <div className="grid gap-2 sm:grid-cols-2">
              {booking.deposit_payment_status === "bank_transfer_received" ? (
                <label className="group flex cursor-pointer items-center gap-3 rounded-xl border border-primary/20 bg-background/70 p-3 text-sm shadow-sm transition-colors hover:border-primary/45 hover:bg-background has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60">
                  <input type="checkbox" aria-label="Mark deposit refunded" disabled={processing} onChange={() => void markBankTransferRefunded()} className="peer sr-only" />
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-md border-2 border-primary/35 text-transparent transition-all peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:ring-3 peer-focus-visible:ring-primary/25">
                    <CheckCircle2 className="size-3.5" aria-hidden="true" />
                  </span>
                  <span className="font-medium group-hover:text-primary">Mark deposit refunded</span>
                </label>
              ) : null}
            </div>
          </section>
        ) : null}
        <AdminErrorDialog message={error} onClose={() => setError("")} />
        {message ? (
          <div role="status" aria-live="polite" className={`fixed inset-x-4 bottom-6 z-50 mx-auto flex max-w-md items-start gap-3 overflow-hidden rounded-2xl border border-primary/25 bg-card/95 px-4 py-3.5 text-sm text-foreground shadow-2xl shadow-black/25 ring-1 ring-black/5 backdrop-blur-md sm:inset-x-auto sm:right-6 sm:mx-0 ${messageClosing ? "animate-toast-exit" : "animate-toast-enter"}`}>
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary" aria-hidden="true">
              <CheckCircle2 className="size-5" />
            </span>
            <div className="min-w-0 pt-0.5">
              <p className="font-semibold tracking-tight">Done</p>
              <p className="mt-0.5 leading-relaxed text-muted-foreground">{message}</p>
            </div>
            <span className="absolute inset-x-0 bottom-0 h-0.5 origin-left animate-toast-progress bg-primary/60" aria-hidden="true" />
          </div>
        ) : null}
        </CardContent> : null}
      </Card>
  );
}
