"use client";

import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import { ArrowUpRight, ShoppingCart } from "lucide-react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useCart } from "@/components/cart-provider";
import { CartQuantityControls } from "@/components/cart-quantity-controls";
import { PackageExtrasOffer } from "@/components/package-extras-offer";
import { hirePricing, type PackageTier } from "@/lib/site-content";

type PackageCardProps = {
  pkg: PackageTier;
  compact?: boolean;
  priority?: boolean;
};

export function PackageCard({ pkg, compact = false, priority = false }: PackageCardProps) {
  const { items, addItem, updateQuantity } = useCart();
  const [showCheckoutPrompt, setShowCheckoutPrompt] = useState(false);
  const cartItemId = `package:${pkg.slug}`;
  const cartQuantity = items.find((item) => item.id === cartItemId)?.quantity ?? 0;
  const cartItem = { id: cartItemId, name: pkg.name, kind: "package" as const, price: pkg.price };
  const imageClassName =
    pkg.slug === "budget-with-a-boom"
      ? "object-contain p-2"
      : "object-contain";

  function handleAddPackageToCart() {
    addItem(cartItem);
    setShowCheckoutPrompt(true);
  }

  return (
    <>
      <Card
        className={`h-full overflow-hidden border ${
          compact ? "gap-0 justify-start" : "justify-between"
        }`}
      >
        <div className={`relative bg-white ${compact ? "h-48 sm:h-52" : "h-56 sm:h-64"}`}>
          <Image
            src={pkg.image}
            alt={pkg.name}
            fill
            sizes="(max-width: 768px) 100vw, 33vw"
            loading={priority ? "eager" : "lazy"}
            className={imageClassName}
          />
        </div>
        {compact ? (
          <CardHeader className="flex flex-col gap-3 border-b border-border/70 p-4 sm:p-5">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
              <div className="min-w-0">
                <p className="text-[0.65rem] font-semibold tracking-[0.18em] text-muted-foreground uppercase">
                  Ready-to-use setup
                </p>
                <CardTitle className="mt-1 text-lg sm:text-xl">{pkg.name}</CardTitle>
                {pkg.notes ? <Badge className="mt-2">{pkg.notes}</Badge> : null}
              </div>
              <div className="relative z-20 min-w-0 shrink-0 rounded-lg border border-border/70 bg-muted/30 px-2 py-1 text-right">
                <p className="text-[0.65rem] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                  Per night
                </p>
                <p className="mt-0.5 whitespace-nowrap text-2xl font-semibold tracking-tight sm:text-3xl">
                  ${pkg.price}
                </p>
              </div>
            </div>
            <CardDescription className="text-sm leading-6">{pkg.bestFor}</CardDescription>
            <div className="grid grid-cols-2 divide-x rounded-lg border border-border/70 bg-muted/30">
              <div className="px-3 py-2.5">
                <p className="text-[0.65rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                  Capacity
                </p>
                <p className="mt-1 text-sm font-medium text-foreground">{pkg.capacity}</p>
              </div>
              <div className="px-3 py-2.5">
                <p className="text-[0.65rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                  Setup
                </p>
                <p className="mt-1 text-sm font-medium text-foreground">Complete system</p>
              </div>
            </div>
          </CardHeader>
        ) : (
          <CardHeader className="flex flex-col items-start gap-2">
            <div className="flex w-full flex-col items-start gap-2 sm:flex-row sm:justify-between">
              <CardTitle className="min-w-0">{pkg.name}</CardTitle>
              {pkg.notes ? <Badge className="max-w-full whitespace-normal text-left">{pkg.notes}</Badge> : null}
            </div>
            <CardDescription>{pkg.bestFor}</CardDescription>
            <p className="mt-2 whitespace-nowrap text-3xl font-semibold tracking-tight">${pkg.price}<span className="text-base font-normal text-muted-foreground"> / night</span></p>
          </CardHeader>
        )}
        <CardContent>
          <p className="mb-4 text-sm text-muted-foreground">{hirePricing.summary}</p>
          {compact ? (
            <>
              <div className="flex min-h-20 items-center sm:min-h-24">
                <p className="text-sm leading-6 text-muted-foreground">{pkg.summary}</p>
              </div>
              <div className="mt-5 border-t border-border/70 pt-4">
                <p className="text-sm font-semibold text-foreground">In the box</p>
                <ul className="mt-2 space-y-2 text-sm leading-5 text-muted-foreground">
                  {pkg.inclusions.map((item) => (
                    <li key={item}>- {item}</li>
                  ))}
                </ul>
              </div>
            </>
          ) : (
            <>
              <p className="text-sm font-medium text-foreground">Ideal for {pkg.capacity}</p>
              <ul className="mt-4 space-y-2 text-sm text-muted-foreground">
                {pkg.inclusions.map((item) => (
                  <li key={item}>- {item}</li>
                ))}
              </ul>
              <p className="mt-5 rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
                Need anything extra?{" "}
                <Link href="/equipment" className="font-medium text-primary hover:underline">
                  Browse individual equipment
                </Link>{" "}
                and add it to your cart.
              </p>
            </>
          )}
        </CardContent>
        <CardFooter
          className={`flex-col gap-2 ${
            compact ? "mt-auto border-t border-border/70 p-4 sm:p-5" : ""
          }`}
        >
          {cartQuantity ? (
            <CartQuantityControls
              itemName={pkg.name}
              quantity={cartQuantity}
              onDecrease={() => updateQuantity(cartItemId, cartQuantity - 1)}
              onIncrease={() => addItem(cartItem)}
            />
          ) : <Button
            className={`${compact ? "h-11 w-full" : "w-full"} rounded-xl border border-primary/40 bg-[linear-gradient(135deg,color-mix(in_oklab,var(--primary)_88%,white),color-mix(in_oklab,var(--primary)_78%,white)_42%,color-mix(in_oklab,var(--primary)_70%,black))] text-primary-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_10px_24px_rgb(0_0_0/0.28),0_0_28px_color-mix(in_oklab,var(--primary)_22%,transparent)] transition-all hover:-translate-y-0.5 hover:brightness-105 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.24),0_14px_26px_rgb(0_0_0/0.3),0_0_34px_color-mix(in_oklab,var(--primary)_30%,transparent)]`}
            onClick={handleAddPackageToCart}
          >
            <ShoppingCart className="size-4" aria-hidden="true" />
            Add to cart
          </Button>}
          {compact ? (
            <Button
              variant="ghost"
              className="w-full rounded-xl border border-primary/15 bg-[linear-gradient(180deg,color-mix(in_oklab,var(--background)_95%,var(--primary)_8%),color-mix(in_oklab,var(--background)_82%,black))] text-muted-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_6px_16px_rgb(0_0_0/0.2)] backdrop-blur-sm transition-all hover:-translate-y-0.5 hover:border-primary/35 hover:text-foreground hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_8px_20px_rgb(0_0_0/0.24),0_0_14px_color-mix(in_oklab,var(--primary)_12%,transparent)]"
              nativeButton={false}
              render={<Link href={`/packages?package=${pkg.slug}#package-details-${pkg.slug}`} />}
            >
              View package details
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </Button>
          ) : null}
        </CardFooter>
      </Card>
      <DialogPrimitive.Root open={showCheckoutPrompt} onOpenChange={setShowCheckoutPrompt}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-black/45 transition-opacity duration-300 data-ending-style:opacity-0 data-starting-style:opacity-0 supports-backdrop-filter:backdrop-blur-md" />
          <DialogPrimitive.Popup className="fixed top-1/2 left-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[min(92vw,34rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-3xl border border-white/20 bg-[linear-gradient(155deg,color-mix(in_oklab,var(--background)_78%,black),color-mix(in_oklab,var(--background)_62%,var(--primary)_18%)_48%,color-mix(in_oklab,var(--background)_74%,black))] p-6 text-foreground shadow-[0_28px_70px_rgb(0_0_0/0.45),inset_0_1px_0_rgba(255,255,255,0.22)] ring-1 ring-primary/20 transition-all duration-300 ease-out data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 sm:p-7">
            <div className="pointer-events-none absolute inset-x-10 top-0 h-20 -translate-y-1/2 rounded-full bg-primary/30 blur-2xl" />
            <PackageExtrasOffer onClose={() => setShowCheckoutPrompt(false)} />
          </DialogPrimitive.Popup>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </>
  );
}
