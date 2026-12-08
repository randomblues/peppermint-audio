"use client";

import { useState } from "react";
import { ShoppingCart } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { hirePricing, type EquipmentItem } from "@/lib/site-content";
import { useCart } from "@/components/cart-provider";
import { CartQuantityControls } from "@/components/cart-quantity-controls";
import { EquipmentOptionPrice } from "@/components/equipment-option-price";

type EquipmentDetailProps = {
  item: EquipmentItem;
};

export function EquipmentDetail({ item }: EquipmentDetailProps) {
  const [selectedOption, setSelectedOption] = useState(item.options[0]);
  const { items, addItem, updateQuantity } = useCart();
  const cartItemId = `equipment:${item.slug}:${selectedOption.label}`;
  const cartQuantity = items.find((cartItem) => cartItem.id === cartItemId)?.quantity ?? 0;
  const cartItem = {
    id: cartItemId,
    name: item.name,
    kind: "equipment" as const,
    option: selectedOption.label,
    price: selectedOption.price,
  };

  return (
    <Card className="border">
      <CardHeader>
        <CardTitle>Choose your hire option</CardTitle>
        <p className="text-sm text-muted-foreground">
          Select the option that suits your event. Availability is confirmed before your hire is accepted.
        </p>
      </CardHeader>
      <CardContent>
        <div className="grid gap-3" role="radiogroup" aria-label={`${item.name} hire options`}>
          {item.options.map((option) => {
            const selected = selectedOption.label === option.label;

            return (
              <button
                key={option.label}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setSelectedOption(option)}
                className={`flex min-h-14 items-center justify-between gap-3 rounded-xl border px-4 text-left transition-colors ${
                  selected
                    ? "border-primary bg-primary/5 ring-1 ring-primary"
                    : "hover:border-primary/50"
                }`}
              >
                <span className="font-medium">{option.label}</span>
                <EquipmentOptionPrice option={option} />
              </button>
            );
          })}
        </div>
        <p className="mt-3 text-sm text-muted-foreground">{hirePricing.summary}</p>
        <ul className="mt-6 space-y-3 border-t pt-5 text-sm text-muted-foreground">
          {item.details.map((detail) => (
            <li key={detail}>- {detail}</li>
          ))}
        </ul>
        {cartQuantity ? (
          <div className="mt-6">
            <CartQuantityControls
              itemName={item.name}
              quantity={cartQuantity}
              onDecrease={() => updateQuantity(cartItemId, cartQuantity - 1)}
              onIncrease={() => addItem(cartItem)}
            />
          </div>
        ) : (
          <Button className="mt-6 min-h-12 w-full rounded-xl border border-primary/40 bg-[linear-gradient(135deg,color-mix(in_oklab,var(--primary)_88%,white),color-mix(in_oklab,var(--primary)_78%,white)_42%,color-mix(in_oklab,var(--primary)_70%,black))] text-primary-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_10px_24px_rgb(0_0_0/0.28),0_0_0_28px_color-mix(in_oklab,var(--primary)_22%,transparent)] transition-all hover:-translate-y-0.5 hover:brightness-105 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.24),0_14px_26px_rgb(0_0_0/0.3),0_0_34px_color-mix(in_oklab,var(--primary)_30%,transparent)]" onClick={() => addItem(cartItem)}>
            <ShoppingCart className="size-4" aria-hidden="true" />
            Add to cart
          </Button>
        )}
        <p className="mt-3 text-center text-xs text-muted-foreground">
          We will confirm availability, pickup timing, and the final hire details with you.
        </p>
      </CardContent>
    </Card>
  );
}
