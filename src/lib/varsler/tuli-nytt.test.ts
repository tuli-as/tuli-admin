import { describe, expect, it } from "vitest";
import { TULI_NYTT, tuliNyttFor } from "./tuli-nytt";

const first = TULI_NYTT[TULI_NYTT.length - 1];
const at = (day: string, time = "12:00:00") => new Date(`${day}T${time}+01:00`);

describe("Tuli news", () => {
  it("shows news to a business that was there on the day", () => {
    const ids = tuliNyttFor(at("2026-11-29"), at("2026-11-01"), at("2026-11-14")).map((n) => n.id);
    expect(ids).toContain(first.id);
  });

  it("leaves out news from before the business was made (simulering 2026-11-29)", () => {
    expect(tuliNyttFor(at("2026-11-29"), at("2026-11-01"), at("2026-11-29")).map((n) => n.id)).not.toContain(first.id);
  });

  it("counts the business's day in Oslo, not in UTC", () => {
    // 00:30 in Oslo on the 28th is still the 27th in UTC
    expect(tuliNyttFor(at("2026-11-29"), at("2026-11-01"), at("2026-11-28", "00:30:00")).map((n) => n.id)).not.toContain("varsler");
  });

  it("shows the news on the day the business was made", () => {
    expect(tuliNyttFor(at("2026-11-29"), at("2026-11-01"), at(first.date, "08:00:00")).map((n) => n.id)).toContain(first.id);
  });
});
