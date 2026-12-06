"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";

const STORAGE_KEY = "booked-out-notice-dismissed";
// Midnight 1 January 2027 in Melbourne (AEDT).
const NOTICE_ENDS_AT = Date.parse("2027-01-01T00:00:00+11:00");
const EXCLUDED_PREFIXES = ["/admin", "/pay", "/payment"];

export function BookedOutNotice() {
  const pathname = usePathname() ?? "/";
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (Date.now() >= NOTICE_ENDS_AT) return;
    if (EXCLUDED_PREFIXES.some((prefix) => pathname.startsWith(prefix))) return;
    try {
      if (sessionStorage.getItem(STORAGE_KEY)) return;
    } catch {}
    const timer = window.setTimeout(() => setOpen(true), 0);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  if (!open) return null;

  const dismiss = () => {
    try {
      sessionStorage.setItem(STORAGE_KEY, "1");
    } catch {}
    setOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4"
      onClick={dismiss}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="booked-out-title"
        className="w-full max-w-md rounded-xl border border-border bg-background p-6 text-center shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="booked-out-title" className="text-xl font-semibold">
          We&apos;re fully booked
        </h2>
        <p className="mt-3 text-muted-foreground">
          We are completely booked out until the end of December. If you&apos;re booking for another
          date, please feel free to browse our catalogue.
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Button nativeButton={false} render={<Link href="/packages" onClick={dismiss} />}>Browse catalogue</Button>
          <Button variant="outline" onClick={dismiss}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}
