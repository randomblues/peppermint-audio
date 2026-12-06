import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ pathname: vi.fn(() => "/") }));
vi.mock("next/navigation", () => ({ usePathname: mocks.pathname }));

import { BookedOutNotice } from "./booked-out-notice";

describe("BookedOutNotice", () => {
  beforeEach(() => {
    sessionStorage.clear();
    mocks.pathname.mockReturnValue("/");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-10T10:00:00+11:00"));
  });
  afterEach(() => vi.useRealTimers());

  it("shows on arrival and stays dismissed for the session", async () => {
    const { unmount } = render(<BookedOutNotice />);
    expect(await screen.findByRole("dialog")).toHaveTextContent(
      "completely booked out until the end of December",
    );
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    unmount();
    render(<BookedOutNotice />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("does not show on admin pages", () => {
    mocks.pathname.mockReturnValue("/admin");
    render(<BookedOutNotice />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("stops showing from 1 January in Melbourne", () => {
    vi.setSystemTime(new Date("2027-01-01T00:00:00+11:00"));
    render(<BookedOutNotice />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
