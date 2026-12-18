import { describe, expect, it } from "vitest";
import { DEFAULT_HOURS, serviceLabel } from "./rules";

describe("booking setup (simulering 2026-11-29, V13)", () => {
  it("names a bookable service once when it says it already", () => {
    expect(serviceLabel("Første konsultasjon", "Første konsultasjon")).toBe("Første konsultasjon");
    expect(serviceLabel("Klipp", "Klipp: Kort hår")).toBe("Klipp: Kort hår");
    expect(serviceLabel("Klipp", "Kort hår")).toBe("Klipp: Kort hår");
  });

  it("starts a new person on Monday to Friday 09–17", () => {
    expect(DEFAULT_HOURS.map((h) => h.weekday)).toEqual([1, 2, 3, 4, 5]);
    expect(DEFAULT_HOURS.every((h) => h.startMin === 540 && h.endMin === 1020)).toBe(true);
  });
});
