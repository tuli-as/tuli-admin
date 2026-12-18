import { describe, expect, it } from "vitest";
import { parcelOf } from "./parcel";

const line = (quantity: number, productWeight: number | null, variantWeight: number | null = null, size: { length: number; width: number; height: number } | null = null) => ({ quantity, productWeight, variantWeight, size });

describe("parcelOf", () => {
  it("adds the packed weights, the variant's first", () => {
    expect(parcelOf([line(2, 350), line(1, 350, 1200)], 500).weightGrams).toBe(1900);
  });
  it("uses the default when nothing is known", () => {
    expect(parcelOf([line(3, null)], 500)).toMatchObject({ weightGrams: 500, missing: 3 });
  });
  it("counts what is missing and adds a share of the default for it", () => {
    const p = parcelOf([line(1, 400), line(1, null)], 500);
    expect(p.missing).toBe(1);
    expect(p.weightGrams).toBe(400 + 250);
  });
  it("gives the size only for one unit of one product", () => {
    expect(parcelOf([line(1, 300, null, { length: 20, width: 10, height: 5 })], 500).size).toEqual({ length: 20, width: 10, height: 5 });
    expect(parcelOf([line(2, 300, null, { length: 20, width: 10, height: 5 })], 500).size).toBeNull();
  });
});
