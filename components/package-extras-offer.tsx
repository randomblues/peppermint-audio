"use client";

import Image from "next/image";
import Link from "next/link";
import { Check, Plus, Sparkles } from "lucide-react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";

import { Button } from "@/components/ui/button";
import { useCart } from "@/components/cart-provider";
import { CartQuantityControls } from "@/components/cart-quantity-controls";
import { rentalDays } from "@/lib/payment-flow";
import { equipmentCatalog, hirePricing, packageExtrasOffer } from "@/lib/site-content";

export type PackageExtra = {
  id: string;
  slug: string;
  name: string;
  catalogName: string;
  benefit: string;
  image?: string;
  option: string;
  price: number;
  packagePrice: number;
};

export function packageExtras(): PackageExtra[] {
  return packageExtrasOffer.items.flatMap((extra) => {
    const equipment = equipmentCatalog.find((entry) => entry.slug === extra.slug);
    const option = equipment?.options[0];
    if (!equipment || !option || option.packagePrice === undefined) return [];
    return [{
      id: `equipment:${equipment.slug}:${option.label}`,
      slug: equipment.slug,
      name: extra.name,
      catalogName: equipment.name,
      benefit: extra.benefit,
      image: equipment.image,
      option: option.label,
      price: option.price,
      packagePrice: option.packagePrice,
    }];
  });
}

function formatSaving(cents: number) {
  return cents % 100 === 0 ? `$${cents / 100}` : `$${(cents / 100).toFixed(2)}`;
}

export function PackageExtrasOffer({ onClose }: { onClose: () => void }) {
  const { items, addItem, updateQuantity, hireDates } = useCart();
  const nights = rentalDays(hireDates.pickupDate, hireDates.dropoffDate) ?? 1;
  const nightsMultiplier = 1 + hirePricing.additionalNightRate * (nights - 1);
  const extras = packageExtras();
  const quantityOf = (extra: PackageExtra) => items.find((item) => item.id === extra.id)?.quantity ?? 0;
  const notAdded = extras.filter((extra) => quantityOf(extra) === 0);
  const bundlePrice = notAdded.reduce((sum, extra) => sum + extra.packagePrice, 0);
  const bundleSaving = notAdded.reduce((sum, extra) => sum + extra.price - extra.packagePrice, 0);
  const addedSavingCents = Math.round(extras.reduce((sum, extra) => sum + (extra.price - extra.packagePrice) * quantityOf(extra), 0) * 100 * nightsMultiplier);

  const add = (extra: PackageExtra) => addItem({
    id: extra.id,
    name: extra.catalogName,
    kind: "equipment",
    option: extra.option,
    price: extra.price,
  });

  return (
    <>
      <p className="relative inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
        <Sparkles className="size-3.5" aria-hidden="true" />
        {packageExtrasOffer.eyebrow}
      </p>
      <DialogPrimitive.Title className="relative mt-3 text-2xl font-semibold leading-tight">
        {packageExtrasOffer.title}
      </DialogPrimitive.Title>
      <DialogPrimitive.Description className="relative mt-1.5 text-sm leading-6 text-muted-foreground">
        {packageExtrasOffer.description}
      </DialogPrimitive.Description>

      <ul className="relative mt-5 grid gap-3 sm:grid-cols-2">
        {extras.map((extra) => {
          const quantity = quantityOf(extra);
          const added = quantity > 0;
          return (
            <li
              key={extra.id}
              className={`grid grid-cols-[5.5rem_minmax(0,1fr)] gap-3 rounded-2xl border p-3 transition-colors duration-200 sm:grid-cols-1 ${
                added ? "border-primary/60 bg-primary/10" : "border-white/15 bg-white/5"
              }`}
            >
              <Link
                href={`/equipment/${extra.slug}`}
                onClick={onClose}
                aria-label={`View ${extra.name} details`}
                className="relative block aspect-square overflow-hidden rounded-xl bg-white sm:aspect-[4/3]"
              >
                {extra.image ? (
                  <Image src={extra.image} alt={extra.name} fill loading="eager" sizes="(max-width: 640px) 88px, 220px" className="object-contain p-2 motion-safe:transition-transform motion-safe:duration-300 hover:scale-105" />
                ) : null}
                <span className="absolute top-1.5 left-1.5 rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold text-primary-foreground shadow">
                  Save ${extra.price - extra.packagePrice}
                </span>
                {added ? (
                  <span className="absolute right-1.5 bottom-1.5 flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground shadow" aria-hidden="true">
                    <Check className="size-4" />
                  </span>
                ) : null}
              </Link>
              <div className="flex min-w-0 flex-col">
                <p className="text-base font-semibold leading-tight">{extra.name}</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">{extra.benefit}</p>
                <p className="mt-2 flex flex-wrap items-baseline gap-x-1.5 text-sm">
                  <s className="text-muted-foreground" aria-label={`Was $${extra.price}`}>${extra.price}</s>
                  <span className="text-lg font-bold text-primary">${extra.packagePrice}</span>
                  <span className="text-xs text-muted-foreground">/ night</span>
                </p>
                <div className="mt-auto pt-2.5">
                  {added ? (
                    <CartQuantityControls
                      itemName={extra.name}
                      quantity={quantity}
                      onDecrease={() => updateQuantity(extra.id, quantity - 1)}
                      onIncrease={() => add(extra)}
                    />
                  ) : (
                    <Button
                      type="button"
                      className="h-10 w-full rounded-xl"
                      aria-label={`Add ${extra.name} for $${extra.packagePrice} a night`}
                      onClick={() => add(extra)}
                    >
                      <Plus className="size-4" aria-hidden="true" />
                      Add
                    </Button>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      {notAdded.length > 1 ? (
        <Button
          type="button"
          variant="outline"
          className="relative mt-3 h-auto min-h-11 w-full flex-wrap justify-center gap-x-2 rounded-xl border-primary/40 bg-primary/10 py-2 text-foreground hover:bg-primary/20"
          onClick={() => notAdded.forEach(add)}
        >
          <span className="font-semibold">{packageExtrasOffer.bundleLabel} · ${bundlePrice} / night</span>
          <span className="text-primary">Save ${bundleSaving}</span>
        </Button>
      ) : null}

      <p aria-live="polite" className="relative mt-3 min-h-5 text-center text-sm font-medium text-primary">
        {addedSavingCents > 0 ? `You're saving ${formatSaving(addedSavingCents)} with your package.` : ""}
      </p>

      <div className="relative mt-3 grid gap-3 sm:grid-cols-2">
        <Button
          variant="outline"
          className="w-full rounded-xl border border-white/20 bg-white/5 text-foreground hover:bg-white/10"
          onClick={onClose}
        >
          {packageExtrasOffer.dismissLabel}
        </Button>
        <Button
          className="w-full rounded-xl border border-primary/40 bg-[linear-gradient(135deg,color-mix(in_oklab,var(--primary)_88%,white),color-mix(in_oklab,var(--primary)_72%,black))] text-primary-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_12px_26px_rgb(0_0_0/0.28)] transition-all hover:-translate-y-0.5 hover:brightness-105"
          nativeButton={false}
          render={<Link href="/cart" />}
          onClick={onClose}
        >
          {packageExtrasOffer.continueLabel}
        </Button>
      </div>
    </>
  );
}
