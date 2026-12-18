import { describe, expect, it } from "vitest";
import { addDays, formatMinutes, osloParts, osloToUtc, parseTime, weekdayOf } from "./time";

describe("osloToUtc", () => {
  it("winter time is UTC+1", () => {
    expect(osloToUtc("2027-01-10", 9 * 60).toISOString()).toBe("2027-01-10T08:00:00.000Z");
  });
  it("summer time is UTC+2", () => {
    expect(osloToUtc("2027-06-10", 9 * 60).toISOString()).toBe("2027-06-10T07:00:00.000Z");
  });
  it("the day summer time starts (28 March 2027): after the gap", () => {
    expect(osloToUtc("2027-03-28", 1 * 60 + 30).toISOString()).toBe("2027-03-28T00:30:00.000Z");
    expect(osloToUtc("2027-03-28", 3 * 60).toISOString()).toBe("2027-03-28T01:00:00.000Z");
    // 02:30 does not exist in Oslo that night: moved to 03:30
    expect(osloToUtc("2027-03-28", 2 * 60 + 30).toISOString()).toBe("2027-03-28T01:30:00.000Z");
  });
  it("the day summer time ends (31 October 2027): the first 02:30", () => {
    expect(osloToUtc("2027-10-31", 2 * 60 + 30).toISOString()).toBe("2027-10-31T00:30:00.000Z");
    expect(osloToUtc("2027-10-31", 9 * 60).toISOString()).toBe("2027-10-31T08:00:00.000Z");
  });
  it("reads back as the same Oslo time", () => {
    for (const date of ["2027-01-01", "2027-03-27", "2027-03-29", "2027-07-15", "2027-10-30", "2027-11-01"]) {
      for (const m of [0, 8 * 60, 12 * 60 + 15, 23 * 60 + 45]) {
        const back = osloParts(osloToUtc(date, m));
        expect(back).toMatchObject({ date, minutes: m });
      }
    }
  });
});

describe("dates and times", () => {
  it("weekday: 1 is Monday, 7 is Sunday", () => {
    expect(weekdayOf("2027-01-11")).toBe(1);
    expect(weekdayOf("2027-01-17")).toBe(7);
  });
  it("addDays crosses months and years", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });
  it("formats and parses clock times", () => {
    expect(formatMinutes(570)).toBe("09:30");
    expect(parseTime("9:30")).toBe(570);
    expect(parseTime("24:00")).toBe(1440);
    expect(parseTime("25:00")).toBeNull();
    expect(parseTime("abc")).toBeNull();
  });
});
