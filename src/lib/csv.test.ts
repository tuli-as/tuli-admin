import { describe, expect, it } from "vitest";
import { csvCell } from "./csv";

describe("cells in the CSV files", () => {
  it("never start a formula", () => {
    for (const v of ["=HYPERLINK(\"https://a.example\")", "+1+1", "-2+3", "@SUM(A1)", "\t=1", "\r=1"]) expect(csvCell(v).startsWith(`"'`), v).toBe(true);
  });

  it("keep names, addresses and numbers as they are", () => {
    expect(csvCell("Kari Nordmann")).toBe('"Kari Nordmann"');
    expect(csvCell('Si "hei"')).toBe('"Si ""hei"""');
    expect(csvCell("-125,50")).toBe('"-125,50"');
    expect(csvCell("-1 250")).toBe('"-1 250"');
    expect(csvCell("12.5")).toBe('"12.5"');
  });
});
