"use client";

import {
  createContext,
  startTransition,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { z } from "zod";

import { catalogLineItemFromKey, catalogPackagePriceCents } from "@/lib/booking-line-items";
import { rentalDays } from "@/lib/payment-flow";

const hireDatesSchema = z.object({
  pickupDate: z.string(),
  dropoffDate: z.string(),
}).refine(({ pickupDate, dropoffDate }) =>
  (!pickupDate || rentalDays(pickupDate, pickupDate) !== null)
  && (!dropoffDate || rentalDays(dropoffDate, dropoffDate) !== null)
  && (!pickupDate || !dropoffDate || dropoffDate >= pickupDate),
);

type HireDates = z.infer<typeof hireDatesSchema>;
const emptyHireDates: HireDates = { pickupDate: "", dropoffDate: "" };

export const MAX_CART_ITEM_QUANTITY = 100;

type CartItem = {
  id: string;
  name: string;
  kind: "package" | "equipment";
  option?: string;
  price: number;
  quantity: number;
};

type PricedCartItem = CartItem & { standardPrice?: number };

const cartItemsSchema = z.array(z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  kind: z.enum(["package", "equipment"]),
  option: z.string().optional(),
  price: z.number().finite().nonnegative(),
  quantity: z.number().int().min(1).max(MAX_CART_ITEM_QUANTITY),
})).max(100);

type CartContextValue = {
  items: PricedCartItem[];
  addItem: (item: Omit<CartItem, "quantity">) => void;
  removeItem: (id: string) => void;
  updateQuantity: (id: string, quantity: number) => void;
  clearCart: () => void;
  hireDates: HireDates;
  setHireDates: (dates: HireDates) => void;
  total: number;
  itemCount: number;
};

const storageKey = "peppermint-audio-cart";
const datesStorageKey = "peppermint-audio-hire-dates";
const CartContext = createContext<CartContextValue | null>(null);
const emptyCart: CartContextValue = {
  items: [],
  addItem: () => undefined,
  removeItem: () => undefined,
  updateQuantity: () => undefined,
  clearCart: () => undefined,
  hireDates: emptyHireDates,
  setHireDates: () => undefined,
  total: 0,
  itemCount: 0,
};

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [hireDates, setHireDates] = useState<HireDates>(emptyHireDates);
  const [datesHydrated, setDatesHydrated] = useState(false);

  useEffect(() => {
    let dates = emptyHireDates;
    try {
      const stored = window.localStorage.getItem(datesStorageKey);
      if (stored) {
        const result = hireDatesSchema.safeParse(JSON.parse(stored));
        if (!result.success) throw new Error("Stored hire dates are invalid.");
        dates = result.data;
      }
    } catch (error) {
      console.warn("Could not restore hire dates. Please select your dates again.", error);
      window.localStorage.removeItem(datesStorageKey);
    }
    startTransition(() => {
      setHireDates(dates);
      setDatesHydrated(true);
    });
  }, []);

  useEffect(() => {
    if (!datesHydrated) return;
    window.localStorage.setItem(datesStorageKey, JSON.stringify(hireDates));
  }, [datesHydrated, hireDates]);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(storageKey);
      const restored = (stored ? cartItemsSchema.parse(JSON.parse(stored)) : [])
        .filter((item) => catalogLineItemFromKey(item.id) !== null);
      startTransition(() => {
        setItems(restored);
        setHydrated(true);
      });
    } catch (error) {
      console.warn("Could not restore your cart. Please select your hire items again.", error);
      window.localStorage.removeItem(storageKey);
      startTransition(() => setHydrated(true));
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    window.localStorage.setItem(storageKey, JSON.stringify(items));
  }, [hydrated, items]);

  const value = useMemo<CartContextValue>(() => {
    const pricedItems = withPackagePricing(items);
    return {
    items: pricedItems,
    addItem: (item) => setItems((current) => {
      const existing = current.find((entry) => entry.id === item.id);
      if (existing) {
        return current.map((entry) =>
          entry.id === item.id ? { ...entry, quantity: Math.min(MAX_CART_ITEM_QUANTITY, entry.quantity + 1) } : entry,
        );
      }
      return [...current, { ...item, quantity: 1 }];
    }),
    removeItem: (id) => setItems((current) => current.filter((item) => item.id !== id)),
    updateQuantity: (id, quantity) =>
      setItems((current) =>
        quantity > 0
          ? current.map((item) =>
            item.id === id ? { ...item, quantity: Math.min(MAX_CART_ITEM_QUANTITY, quantity) } : item,
          )
          : current.filter((item) => item.id !== id),
      ),
    clearCart: () => {
      setItems([]);
      setHireDates(emptyHireDates);
    },
    hireDates,
    setHireDates,
    total: pricedItems.reduce((sum, item) => sum + item.price * item.quantity, 0),
    itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
    };
  }, [items, hireDates]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function withPackagePricing(items: CartItem[]): PricedCartItem[] {
  const hasPackage = items.some((item) => item.kind === "package");
  return items.map((item) => {
    const standardPrice = (catalogLineItemFromKey(item.id)?.unitPriceCents ?? Math.round(item.price * 100)) / 100;
    const packagePriceCents = catalogPackagePriceCents(item.id);
    return hasPackage && packagePriceCents !== null
      ? { ...item, price: packagePriceCents / 100, standardPrice }
      : { ...item, price: standardPrice };
  });
}

export function useCart() {
  return useContext(CartContext) ?? emptyCart;
}
