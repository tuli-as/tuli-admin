import { describe, expect, it } from "vitest";
import { firstDuration } from "./duration";

describe("firstDuration", () => {
  it.each([
    ["30 min", 30],
    ["15–30 min", 15],
    ["1,5 timer", 90],
    ["15 min–1,5 timer", 15],
    ["60 minutter", 60],
    ["45 minutter", 45],
    ["1 t 30 min", 90],
    ["1 time og 15 min", 75],
    ["Heldag 7 timer", 420],
    ["Halvdag (4 timer)", 240],
    ["PT-time 60 min", 60],
    ["Stor hund (150 min)", 150],
    ["2t", 120],
  ])("%s → %i", (text, minutes) => expect(firstDuration(text)).toBe(minutes));
  it("nothing when no length is written", () => {
    expect(firstDuration("Dameklipp")).toBeNull();
    expect(firstDuration("Barn under 12")).toBeNull();
    expect(firstDuration("")).toBeNull();
  });
});
