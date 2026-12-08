import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { Footer } from "./footer";
import { Navbar } from "./navbar";
import { PackageCard } from "./package-card";
import { PackageCarousel } from "./package-carousel";
import { EquipmentCard } from "./equipment-card";
import { CartProvider } from "./cart-provider";
import { CustomerReviews } from "./customer-reviews";
import { PhoneCallButton } from "./phone-call-button";
import { MobileContactBar } from "./mobile-contact-bar";
import { Section } from "./section";
import { WhatsAppButton } from "./whatsapp-button";
import * as googleAds from "@/lib/google-ads";
import { lineItemsFromCart } from "@/lib/booking-line-items";
import { business, equipmentCatalog, packageTiers } from "@/lib/site-content";

const { usePathname } = vi.hoisted(() => ({
  usePathname: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname,
}));

describe("Navbar", () => {
  beforeEach(() => {
    usePathname.mockReturnValue("/");
  });

  it("is hidden from admin pages", () => {
    usePathname.mockReturnValue("/admin");
    render(<Navbar />);

    expect(screen.queryByRole("banner")).not.toBeInTheDocument();
  });

  it("provides desktop navigation and a labelled mobile menu trigger", () => {
    render(<Navbar />);

    expect(screen.getByRole("banner")).toHaveClass("bg-background");
    expect(screen.getByRole("banner")).not.toHaveClass("bg-background/80");
    expect(screen.getByRole("link", { name: "Peppermint Audio" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("button", { name: "Products" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "How It Works" })).toHaveAttribute("href", "/how-it-works");
    expect(screen.getByRole("link", { name: "FAQ" })).toHaveAttribute("href", "/faq");
    expect(screen.queryByText("Book now")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Open cart/ })).toHaveAttribute("href", "/cart");
    expect(screen.getByRole("button", { name: "Open menu" })).toBeInTheDocument();
  });

  it("uses the trimmed logo aligned with the full-width subtitle in the mobile menu", () => {
    render(<Navbar />);
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));

    const dialog = screen.getByRole("dialog", { name: "Peppermint Audio" });
    const logo = within(dialog).getByRole("img", { name: "Peppermint Audio" });
    expect(logo).toHaveAttribute("src", expect.stringContaining("logo-white-trimmed.png"));
    expect(logo).toHaveAttribute("width", "472");
    expect(logo).toHaveAttribute("height", "46");
    expect(logo.parentElement).toHaveClass("items-center", "min-h-7");
    const subtitle = within(dialog).getByText("Audio system hire in Melbourne");
    expect(subtitle.parentElement).toHaveAttribute("data-slot", "sheet-header");
    expect(screen.getByRole("banner", { hidden: true }).querySelector("img")).toHaveAttribute(
      "src",
      expect.stringContaining("logo-white.png"),
    );
  });

  describe("EquipmentCard", () => {
    it.each(equipmentCatalog)("shows product-specific catalogue details for $slug", (item) => {
      render(<EquipmentCard item={item} />);

      expect(screen.getByText(item.description)).toBeInTheDocument();
      if (item.popular) {
        expect(screen.getByText("Popular")).toBeInTheDocument();
        expect(screen.getByText("Popular").querySelector("svg")).toBeNull();
      } else {
        expect(screen.queryByText("Popular")).not.toBeInTheDocument();
      }
      for (const detail of item.details) {
        expect(screen.getByText(`- ${detail}`)).toBeInTheDocument();
      }
      expect(screen.getByRole("button", { name: "Add to cart" }).closest('[data-slot="card-footer"]')).toHaveClass("mt-auto");
      expect(screen.queryByText(/Availability confirmed before hire|Collected from Abbotsford 3067/)).not.toBeInTheDocument();
    });

    it("adds the pre-filled BeamZ smoke machine to the cart at its catalogue rate", () => {
      localStorage.clear();
      const item = equipmentCatalog.find((candidate) => candidate.slug === "beamz-s1500");
      if (!item) throw new Error("BeamZ S1500 smoke machine is missing");

      render(
        <CartProvider>
          <EquipmentCard item={item} />
        </CartProvider>,
      );

      expect(screen.getByText("- Supplied pre-filled with smoke liquid")).toBeInTheDocument();
      expect(screen.getByText("$60 / night")).toBeInTheDocument();
      expect(screen.getByText("$45 with any package")).toBeInTheDocument();
      expect(screen.getByRole("img", { name: item.name })).toHaveAttribute(
        "src",
        expect.stringContaining("beamz-s1500-smoke-machine.webp"),
      );
      expect(screen.getByRole("button", { name: "View details" })).toHaveAttribute(
        "href",
        "/equipment/beamz-s1500",
      );
      fireEvent.click(screen.getByRole("button", { name: "Add to cart" }));
      expect(screen.getByLabelText("Quantity in cart: 1")).toBeInTheDocument();

      expect(lineItemsFromCart(localStorage.getItem("peppermint-audio-cart") ?? "[]")).toEqual([
        expect.objectContaining({
          kind: "equipment",
          name: item.name,
          quantity: 1,
          unitPriceCents: 6000,
        }),
      ]);
      fireEvent.click(screen.getByRole("button", { name: `Add one ${item.name} to cart` }));
      expect(screen.getByLabelText("Quantity in cart: 2")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: `Remove one ${item.name} from cart` }));
      expect(screen.getByLabelText("Quantity in cart: 1")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: `Remove one ${item.name} from cart` }));
      expect(screen.getByRole("button", { name: "Add to cart" })).toBeInTheDocument();
      localStorage.clear();
    });

    it("defaults to the pair option and carries a changed selection into the enquiry", () => {
      const item = {
        slug: "test-speaker",
        name: "Test Speaker",
        category: "Speakers",
        description: "A test speaker.",
        image: "https://images.unsplash.com/test",
        options: [
          { label: "Pair (2 speakers)", price: 95 },
          { label: "Single speaker", price: 55 },
        ],
        details: ["Portable"],
      };

      render(
        <CartProvider>
          <EquipmentCard item={item} />
        </CartProvider>,
      );

      expect(screen.getByRole("button", { name: "Pair (2 speakers) $95 / night" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      fireEvent.click(screen.getByRole("button", { name: "Single speaker $55 / night" }));

      expect(screen.getByRole("button", { name: "Single speaker $55 / night" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      expect(screen.getByRole("button", { name: "Add to cart" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Add to cart" })).toHaveClass("rounded-xl");
      expect(screen.getByRole("button", { name: "View details" })).toHaveAttribute(
        "href",
        "/equipment/test-speaker",
      );
      expect(screen.getByRole("button", { name: "View details" })).toHaveClass("rounded-xl");
      fireEvent.click(screen.getByRole("button", { name: "Add to cart" }));

      expect(JSON.parse(localStorage.getItem("peppermint-audio-cart") ?? "[]")).toEqual([
        {
          id: "equipment:test-speaker:Single speaker",
          name: "Test Speaker",
          kind: "equipment",
          option: "Single speaker",
          price: 55,
          quantity: 1,
        },
      ]);
    });

  });
});

describe("Footer", () => {
  it("shows pickup and contact details without an enquiry button", () => {
    render(<Footer />);

    const footer = screen.getByRole("contentinfo");
    expect(footer).toHaveClass("pb-[calc(5rem+env(safe-area-inset-bottom))]", "md:pb-[calc(3.5rem+env(safe-area-inset-bottom))]");
    expect(footer).not.toHaveClass("md:pb-0");
    expect(within(footer).getByText("Pickup")).toBeInTheDocument();
    expect(within(footer).getByText("Abbotsford 3067")).toBeInTheDocument();
    expect(within(footer).getByText("Servicing")).toBeInTheDocument();
    expect(within(footer).getByText("Melbourne")).toBeInTheDocument();
    expect(within(footer).getByText("Email: contactus@peppermintaudio.com.au")).toBeInTheDocument();
    expect(within(footer).queryByText("Send an enquiry")).not.toBeInTheDocument();
    expect(within(footer).queryByRole("separator")).not.toBeInTheDocument();
    const policies = within(footer).getByRole("navigation", { name: "Policies" });
    expect(within(policies).getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", "/privacy-policy");
    expect(within(policies).getByRole("link", { name: "Terms of Hire" })).toHaveAttribute("href", "/terms-of-hire");
  });
});

describe("PackageCard", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("renders package data and cart actions", () => {
    const pkg = packageTiers[0];
    render(<PackageCard pkg={pkg} />);

    expect(screen.getByText(pkg.name)).toBeInTheDocument();
    expect(screen.getByText(`$${pkg.price}`)).toBeInTheDocument();
    expect(screen.getByText(`Ideal for ${pkg.capacity}`)).toBeInTheDocument();
    expect(screen.getByText(`- ${pkg.inclusions[0]}`)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "View package details" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add to cart" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: pkg.name })).toHaveAttribute(
      "src",
      expect.stringContaining("speech-presentation-package.png"),
    );
  });

  describe("PackageCarousel", () => {
    it("renders every package in a horizontally scrollable region", () => {
      render(<PackageCarousel />);

      expect(screen.getByRole("button", { name: "Previous package" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Next package" })).toBeInTheDocument();
      const controls = screen.getByRole("group", { name: "Package navigation" });
      expect(controls).toHaveClass("flex", "justify-center", "mb-6");
      expect(screen.getByRole("button", { name: "Previous package" }).parentElement).toBe(controls);
      expect(screen.getByRole("button", { name: "Next package" })).toHaveClass("rounded-full", "size-11");
      expect(screen.getByRole("button", { name: "Next package" })).not.toHaveClass("absolute");
      expect(screen.getByLabelText("Choose a package")).toBeInTheDocument();
      for (const pkg of packageTiers) {
        expect(screen.getAllByText(pkg.name).length).toBeGreaterThanOrEqual(1);
      }
      expect(screen.queryByTestId("package-carousel-left-fade")).not.toBeInTheDocument();
    });

    it("advances the selected package when the next control is clicked", () => {
      render(<PackageCarousel />);

      fireEvent.click(screen.getByRole("button", { name: "Next package" }));

      expect(
        screen.getByRole("button", { name: `Show ${packageTiers[1].name}` }),
      ).toHaveAttribute("aria-current", "true");
    });

    it("keeps advancing when the next control is clicked repeatedly", () => {
      render(<PackageCarousel />);

      const nextButton = screen.getByRole("button", { name: "Next package" });
      fireEvent.click(nextButton);
      fireEvent.click(nextButton);

      expect(
        screen.getByRole("button", { name: `Show ${packageTiers[2].name}` }),
      ).toHaveAttribute("aria-current", "true");
    });
  });

  it("stacks the full package title and badge on mobile without narrowing the description or price", () => {
    const pkg = packageTiers.find((packageTier) => packageTier.slug === "big-celebration");
    if (!pkg) throw new Error("Big Celebration package is missing");

    render(<PackageCard pkg={pkg} />);

    const title = screen.getByText(pkg.name);
    const row = title.parentElement;
    expect(row).toHaveClass("flex-col", "items-start", "sm:flex-row", "sm:justify-between", "w-full");
    expect(row?.parentElement).toHaveClass("flex", "flex-col", "items-start");
    expect(screen.getByText("Highly recommended for weddings")).toHaveClass("max-w-full", "whitespace-normal");
    expect(screen.getByText(pkg.bestFor).parentElement).toBe(row?.parentElement);
    expect(screen.getByText("$185")).toHaveClass("whitespace-nowrap");
  });

  it("uses compact content and details link when requested", () => {
    const pkg = packageTiers[0];
    render(<PackageCard pkg={pkg} compact />);

    expect(screen.getByText(pkg.summary)).toHaveClass("text-muted-foreground");
    expect(screen.getByText(pkg.summary).parentElement).toHaveClass("items-center");
    expect(screen.getByText(`- ${pkg.inclusions[0]}`)).toBeInTheDocument();
    expect(screen.getByText("In the box")).toBeInTheDocument();
    for (const inclusion of pkg.inclusions) {
      expect(screen.getByText(`- ${inclusion}`)).toBeInTheDocument();
    }
    expect(screen.queryByRole("button", { name: /more included|Show less/ })).not.toBeInTheDocument();
    expect(screen.queryByText("Optional add-ons")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add to cart" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add to cart" })).toHaveClass("h-11", "w-full", "rounded-xl");
    expect(screen.getByRole("button", { name: "View package details" })).toHaveClass(
      "w-full",
      "rounded-xl",
      "text-muted-foreground",
    );
    expect(screen.getByText("View package details").closest("a")).toHaveAttribute(
      "href",
      `/packages?package=${pkg.slug}#package-details-${pkg.slug}`,
    );
  });

  it("shows the package extras offer immediately after adding a package to the cart", () => {
    const pkg = packageTiers[0];

    render(
      <CartProvider>
        <PackageCard pkg={pkg} />
      </CartProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Add to cart" }));

    const dialog = screen.getByRole("dialog", { name: "Add lights & smoke for less" });
    expect(dialog).toHaveClass("max-h-[calc(100dvh-2rem)]", "overflow-y-auto");
    expect(within(dialog).getByText("Package price unlocked")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Continue to checkout" })).toHaveAttribute("href", "/cart");
    expect(JSON.parse(localStorage.getItem("peppermint-audio-cart") ?? "[]")).toEqual(
      expect.arrayContaining([
        {
          id: `package:${pkg.slug}`,
          name: pkg.name,
          kind: "package",
          price: pkg.price,
          quantity: 1,
        },
      ]),
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Not now" }));
    expect(screen.getByLabelText("Quantity in cart: 1")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: `Add one ${pkg.name} to cart` }));
    expect(screen.getByLabelText("Quantity in cart: 2")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: `Remove one ${pkg.name} from cart` }));
    expect(screen.getByLabelText("Quantity in cart: 1")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: `Remove one ${pkg.name} from cart` }));
    expect(screen.getByRole("button", { name: "Add to cart" })).toBeInTheDocument();
  });

  it.each(packageTiers.map((pkg) => [pkg.name, pkg] as const))(
    "offers only the party bar lights and smoke machine at package prices for %s",
    (_name, pkg) => {
      render(
        <CartProvider>
          <PackageCard pkg={pkg} />
        </CartProvider>,
      );

      fireEvent.click(screen.getByRole("button", { name: "Add to cart" }));

      const dialog = screen.getByRole("dialog", { name: "Add lights & smoke for less" });
      const offers = within(dialog).getAllByRole("listitem");
      expect(offers).toHaveLength(2);
      expect(offers[0]).toHaveTextContent("Party Bar Lights");
      expect(offers[1]).toHaveTextContent("Smoke Machine");
      expect(within(dialog).queryByText(/PAR Can/i)).not.toBeInTheDocument();
      expect(within(dialog).queryByText(/microphone/i)).not.toBeInTheDocument();
      expect(within(dialog).queryByText("CR Lite MagikBar Hub Party Bar")).not.toBeInTheDocument();
      expect(within(dialog).queryByText("BeamZ S1500 Smoke Machine")).not.toBeInTheDocument();
      expect(within(dialog).getByRole("img", { name: "Party Bar Lights" })).toBeInTheDocument();
      expect(within(dialog).getByRole("img", { name: "Smoke Machine" })).toBeInTheDocument();
      expect(within(dialog).getByLabelText("Was $30").closest("p")).toHaveTextContent("$30$20/ night");
      expect(within(dialog).getByLabelText("Was $60").closest("p")).toHaveTextContent("$60$45/ night");
      expect(within(offers[0]).getByText("Save $10")).toBeInTheDocument();
      expect(within(offers[1]).getByText("Save $15")).toBeInTheDocument();
      expect(within(dialog).getByRole("link", { name: "View Party Bar Lights details" })).toHaveAttribute(
        "href",
        "/equipment/hire-party-lights-bar",
      );
      expect(within(dialog).getByRole("link", { name: "View Smoke Machine details" })).toHaveAttribute(
        "href",
        "/equipment/beamz-s1500",
      );
    },
  );

  it("adds a package extra as individual equipment and switches to quantity controls", () => {
    const pkg = packageTiers.find((packageTier) => packageTier.slug === "standard-party-events");
    if (!pkg) throw new Error("Standard Party & Events package is missing");

    render(
      <CartProvider>
        <PackageCard pkg={pkg} />
      </CartProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Add to cart" }));
    const dialog = screen.getByRole("dialog", { name: "Add lights & smoke for less" });
    expect(within(dialog).getByRole("button", { name: /^Add both · \$65 \/ night/ })).toHaveTextContent("Save $25");
    fireEvent.click(within(dialog).getByRole("button", { name: "Add Party Bar Lights for $20 a night" }));

    expect(within(dialog).getByRole("group", { name: "Party Bar Lights quantity controls" })).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: /^Add both/ })).not.toBeInTheDocument();
    expect(within(dialog).getByText("You're saving $10 with your package.")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Add one Party Bar Lights to cart" }));
    expect(within(dialog).getByText("You're saving $20 with your package.")).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("peppermint-audio-cart") ?? "[]")).toEqual(
      expect.arrayContaining([
        {
          id: "equipment:hire-party-lights-bar:Single item",
          name: "CR Lite MagikBar Hub Party Bar",
          kind: "equipment",
          option: "Single item",
          price: 30,
          quantity: 2,
        },
      ]),
    );
    expect(lineItemsFromCart(localStorage.getItem("peppermint-audio-cart") ?? "[]")).toEqual([
      expect.objectContaining({ kind: "package", unitPriceCents: 12500 }),
      expect.objectContaining({ catalogKey: "equipment:hire-party-lights-bar:Single item", unitPriceCents: 2000, quantity: 2 }),
    ]);
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove one Party Bar Lights from cart" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove one Party Bar Lights from cart" }));
    expect(within(dialog).getByRole("button", { name: "Add Party Bar Lights for $20 a night" })).toBeInTheDocument();
    expect(within(dialog).queryByText(/You're saving/)).not.toBeInTheDocument();
  });

  it("adds both package extras at once and reports the saving across the hire dates", () => {
    const pkg = packageTiers.find((packageTier) => packageTier.slug === "standard-party-events");
    if (!pkg) throw new Error("Standard Party & Events package is missing");
    localStorage.setItem("peppermint-audio-hire-dates", JSON.stringify({ pickupDate: "2030-03-01", dropoffDate: "2030-03-03" }));

    render(
      <CartProvider>
        <PackageCard pkg={pkg} />
      </CartProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Add to cart" }));
    const dialog = screen.getByRole("dialog", { name: "Add lights & smoke for less" });
    fireEvent.click(within(dialog).getByRole("button", { name: /^Add both/ }));

    expect(within(dialog).queryByRole("button", { name: /^Add both/ })).not.toBeInTheDocument();
    expect(within(dialog).getByRole("group", { name: "Party Bar Lights quantity controls" })).toBeInTheDocument();
    expect(within(dialog).getByRole("group", { name: "Smoke Machine quantity controls" })).toBeInTheDocument();
    expect(within(dialog).getByText("You're saving $37.50 with your package.")).toBeInTheDocument();
    expect(lineItemsFromCart(localStorage.getItem("peppermint-audio-cart") ?? "[]")).toEqual([
      expect.objectContaining({ kind: "package" }),
      expect.objectContaining({ catalogKey: "equipment:hire-party-lights-bar:Single item", unitPriceCents: 2000 }),
      expect.objectContaining({ catalogKey: "equipment:beamz-s1500:Single smoke machine", unitPriceCents: 4500 }),
    ]);
  });

  it("closes the offer when a product image is opened", () => {
    render(
      <CartProvider>
        <PackageCard pkg={packageTiers[0]} />
      </CartProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Add to cart" }));
    fireEvent.click(screen.getByRole("link", { name: "View Smoke Machine details" }));
    expect(screen.queryByRole("dialog", { name: "Add lights & smoke for less" })).not.toBeInTheDocument();
  });

  it("gives the boom package artwork extra space around the subwoofer", () => {
    const pkg = packageTiers.find((packageTier) => packageTier.slug === "budget-with-a-boom");
    if (!pkg) throw new Error("Budget With A Boom package is missing");

    render(<PackageCard pkg={pkg} compact />);

    expect(screen.getByRole("img", { name: pkg.name })).toHaveClass("p-2");
    expect(screen.getByText("View package details").closest("a")).toHaveAttribute(
      "href",
      `/packages?package=${pkg.slug}#package-details-${pkg.slug}`,
    );
  });
});

describe("CustomerReviews", () => {
  it("shows the supplied customer reviews with five-star ratings", () => {
    render(<CustomerReviews />);

    expect(screen.getByRole("region", { name: "Customer reviews" })).toBeInTheDocument();
    expect(screen.getByText("Stan Nicholson")).toBeInTheDocument();
    expect(screen.getByText(/sound system was a great price/)).toBeInTheDocument();
    expect(screen.getAllByLabelText("5 out of 5 stars")).toHaveLength(10);
  });
});

describe("PhoneCallButton", () => {
  it("tracks phone clicks and keeps the tap-to-call link", () => {
    const trackClick = vi.spyOn(googleAds, "trackGoogleAdsPhoneClick");
    render(<PhoneCallButton phone="0452 316 823" />);

    const link = screen.getByRole("button", { name: "Call 0452 316 823" });
    expect(link).toHaveAttribute("href", "tel:0452316823");
    fireEvent.click(link);

    expect(trackClick).toHaveBeenCalledTimes(1);
  });
});

describe("WhatsAppButton", () => {
  beforeEach(() => usePathname.mockReset());

  it("renders an accessible WhatsApp link on public pages", () => {
    usePathname.mockReturnValue("/contact");
    render(<WhatsAppButton />);

    const link = screen.getByRole("link", { name: "Chat with Peppermint Audio on WhatsApp" });
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noreferrer");
    expect(link).toHaveAttribute("href", expect.stringContaining("wa.me/61452316823"));
    expect(link).toHaveTextContent("Chat on WhatsApp");
  });

  describe("MobileContactBar", () => {
    beforeEach(() => usePathname.mockReset());

    it("emphasises the mobile prompt while keeping the desktop treatment", () => {
      usePathname.mockReturnValue("/cart");
      render(<MobileContactBar />);

      const availabilityButton = screen.getByRole("button", { name: "Check availability" });
      expect(availabilityButton).toHaveClass(
        "min-h-16",
        "md:min-h-14",
        "bg-background/95",
        "text-foreground",
        "border-primary/65",
        "md:border-primary/45",
      );
      expect(availabilityButton.closest(".fixed")).toHaveClass("bottom-[max(0.5rem,env(safe-area-inset-bottom))]");
      expect(availabilityButton.closest(".fixed")).not.toHaveClass("pb-[env(safe-area-inset-bottom)]");
      expect(within(availabilityButton).getByText("Check availability")).toHaveClass("text-base", "md:text-sm");
      expect(within(availabilityButton).getByText("We'll help you find the right setup")).toHaveClass(
        "block",
        "text-muted-foreground",
      );
    });

    it("uses the desktop icon treatment and staggered pulse at every viewport", () => {
      usePathname.mockReturnValue("/cart");
      render(<MobileContactBar />);

      const button = screen.getByRole("button", { name: "Check availability" });
      const iconShell = button.querySelector(".availability-cta-icon-shell");
      expect(iconShell).toHaveClass(
        "size-9",
        "bg-primary/18",
        "text-primary",
        "ring-1",
        "ring-primary/35",
      );
      expect(iconShell?.className).not.toMatch(/(?:^|\s)(?:sm|md|lg|xl|2xl):/);
      expect(button.querySelector(".availability-cta-icon")).toHaveClass("size-4");
      const pulses = button.querySelectorAll(".availability-cta-pulse");
      expect(pulses).toHaveLength(2);
      for (const pulse of pulses) {
        expect(pulse).toHaveAttribute("aria-hidden", "true");
        expect(pulse).toHaveClass("bg-primary/40", "opacity-0");
      }
      expect(pulses[1]).toHaveClass("availability-cta-pulse-delay");
    });

    it("opens a unified availability contact sheet on public pages", () => {
      usePathname.mockReturnValue("/packages");
      render(<MobileContactBar />);

      const availabilityButton = screen.getByRole("button", { name: "Check availability" });
      expect(availabilityButton).toBeInTheDocument();
      expect(availabilityButton.querySelector(".availability-cta-icon-shell")).toBeInTheDocument();
      expect(availabilityButton.querySelector("svg")).toHaveClass("availability-cta-icon");
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: "Check availability" }));

      const sheet = screen.getByRole("dialog");
      expect(within(sheet).getByText("Let's check your date")).toBeInTheDocument();
      expect(within(sheet).getByRole("link", { name: /WhatsApp/ })).toHaveAttribute(
        "href",
        expect.stringContaining("wa.me/61452316823"),
      );
      expect(within(sheet).getByRole("link", { name: /Call/ })).toHaveAttribute("href", "tel:0452316823");
      expect(within(sheet).getByRole("link", { name: /Email/ })).toHaveAttribute(
        "href",
        `mailto:${business.email}`,
      );
    });

    it("is hidden from admin pages", () => {
      usePathname.mockReturnValue("/admin");
      render(<MobileContactBar />);

      expect(screen.queryByRole("button", { name: "Check availability" })).not.toBeInTheDocument();
    });

    it("stays out of the way during booking, payment and calendar actions", () => {
      for (const pathname of ["/booking", "/pay/test-token", "/calendar/test-token"]) {
        usePathname.mockReturnValue(pathname);
        const { unmount } = render(<MobileContactBar />);
        expect(screen.queryByRole("button", { name: "Check availability" })).not.toBeInTheDocument();
        unmount();
      }
    });

  });

  it("tracks WhatsApp clicks", () => {
    const trackClick = vi.spyOn(googleAds, "trackGoogleAdsWhatsAppClick");
    usePathname.mockReturnValue("/contact");
    render(<WhatsAppButton />);

    fireEvent.click(screen.getByRole("link", { name: "Chat with Peppermint Audio on WhatsApp" }));

    expect(trackClick).toHaveBeenCalledTimes(1);
  });

  it("is hidden from admin pages", () => {
    usePathname.mockReturnValue("/admin");
    render(<WhatsAppButton />);

    expect(screen.queryByRole("link", { name: "Chat with Peppermint Audio on WhatsApp" })).not.toBeInTheDocument();
  });
});

describe("Section", () => {
  it("renders optional headings and preserves child content", () => {
    render(
      <Section eyebrow="Packages" title="Choose a package" description="Ready-to-use systems.">
        <button type="button">Continue</button>
      </Section>,
    );

    expect(screen.getByText("Packages")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Choose a package" })).toBeInTheDocument();
    expect(screen.getByText("Ready-to-use systems.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continue" })).toBeInTheDocument();
  });

  it("omits optional content when it is not supplied", () => {
    render(
      <Section title="A title">
        <p>Body</p>
      </Section>,
    );

    expect(screen.getByRole("heading", { level: 2, name: "A title" })).toBeInTheDocument();
    expect(screen.queryByText("Packages")).not.toBeInTheDocument();
    expect(screen.queryByText("Ready-to-use systems.")).not.toBeInTheDocument();
  });

  it("supports rendering an h1 when requested", () => {
    render(
      <Section title="Page heading" headingAs="h1">
        <p>Body</p>
      </Section>,
    );

    expect(screen.getByRole("heading", { level: 1, name: "Page heading" })).toBeInTheDocument();
  });
});
