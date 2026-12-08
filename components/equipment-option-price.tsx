"use client";

import { useCart } from "@/components/cart-provider";
import { hirePricing, type EquipmentOption } from "@/lib/site-content";

export function EquipmentOptionPrice({ option }: { option: EquipmentOption }) {
  const { items } = useCart();
  const { packagePrice } = option;
  if (packagePrice === undefined) return <span className="shrink-0 font-semibold">${option.price} / night</span>;
  if (items.some((item) => item.kind === "package")) {
    return (
      <span className="shrink-0 font-semibold">
        <s className="font-normal text-muted-foreground" aria-label={`Was $${option.price}`}>${option.price}</s> ${packagePrice} / night
      </span>
    );
  }
  return (
    <span className="flex shrink-0 flex-col items-end text-right">
      <span className="font-semibold">${option.price} / night</span>
      <span className="text-xs font-medium text-primary">${packagePrice} {hirePricing.packageExtrasLabel}</span>
    </span>
  );
}
