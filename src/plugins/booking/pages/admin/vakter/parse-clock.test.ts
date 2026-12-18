import { describe, expect, it } from "vitest";
import { parseClock } from "./TimePicker";

describe("parseClock", () => {
  it("reads the ways people write a time", () => {
    expect(parseClock("11:20")).toBe(680);
    expect(parseClock("11.20")).toBe(680);
    expect(parseClock("1120")).toBe(680);
    expect(parseClock("920")).toBe(560);
    expect(parseClock("9:05")).toBe(545);
    expect(parseClock("11")).toBe(660);
    expect(parseClock(" 7 ")).toBe(420);
    expect(parseClock("24:00")).toBe(1440);
  });
  it("says no to what is not a time", () => {
    for (const bad of ["", "abc", "11:60", "25", "24:15", "11:2:3", "12345"]) expect(parseClock(bad)).toBeNull();
  });
});
