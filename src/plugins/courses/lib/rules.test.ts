import { describe, expect, it } from "vitest";
import { bookable, canCancel, cancelDeadline, courseSlug, offerExpiry, seatsLeft, startOf, weeklySessions } from "./rules";

const now = new Date("2026-12-01T12:00:00Z");
const h = (n: number) => new Date(now.getTime() + n * 3_600_000);

describe("course rules", () => {
  it("counts seats, never below nothing", () => {
    expect(seatsLeft(8, 3)).toBe(5);
    expect(seatsLeft(8, 9)).toBe(0);
  });

  it("starts a series at its first session, the others at their own", () => {
    const sessions = [{ startsAt: h(72) }, { startsAt: h(24) }];
    expect(startOf("rekke", null, sessions)).toEqual(h(24));
    expect(startOf("enkelt", { startsAt: h(5) }, sessions)).toEqual(h(5));
    expect(startOf("rekke", null, [])).toBeNull();
  });

  it("lets participants cancel until the deadline", () => {
    expect(canCancel(h(49), 48, now)).toBe(true);
    expect(canCancel(h(47), 48, now)).toBe(false);
    expect(canCancel(null, 48, now)).toBe(false);
    expect(cancelDeadline(h(50), 48)).toEqual(h(2));
  });

  it("is open for sign-up only when published and not started", () => {
    expect(bookable(h(1), true, now)).toBe(true);
    expect(bookable(h(1), false, now)).toBe(false);
    expect(bookable(h(-1), true, now)).toBe(false);
  });

  it("keeps an offered seat 24 hours, but not closer than 2 hours to the start", () => {
    expect(offerExpiry(h(100), now)).toEqual(h(24));
    expect(offerExpiry(h(10), now)).toEqual(h(8));
    expect(offerExpiry(h(1), now)).toBeNull();
  });

  it("makes the weekly sessions in Oslo time, across the change to winter time", () => {
    // Tuesdays 18:00 for 90 minutes, October 2026 (summer time ends 25 October)
    const s = weeklySessions({ weekday: 2, startMin: 18 * 60, durationMin: 90, from: "2026-10-19", to: "2026-11-03" });
    expect(s.map((x) => x.startsAt.toISOString())).toEqual(["2026-10-20T16:00:00.000Z", "2026-10-27T17:00:00.000Z", "2026-11-03T17:00:00.000Z"]);
    expect(s[0].endsAt.toISOString()).toBe("2026-10-20T17:30:00.000Z");
    expect(weeklySessions({ weekday: 2, startMin: 600, durationMin: 60, from: "2026-12-10", to: "2026-12-01" })).toEqual([]);
  });

  it("makes an address from the title", () => {
    expect(courseSlug("Drei din første kopp!")).toBe("drei-din-forste-kopp");
    expect(courseSlug("   ")).toBe("kurs");
  });
});
