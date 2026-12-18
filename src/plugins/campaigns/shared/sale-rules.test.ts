import { describe, expect, it } from "vitest";
import { bestSale, coversProduct, saleBadge, salePrice, type Sale } from "./sale-rules";

const sale = (s: Partial<Sale>): Sale => ({ id: 1, percent: null, amountOre: null, scope: "alle", target: "", ...s });

describe("sale rules", () => {
  it("covers all, a category, a brand or chosen products", () => {
    const p = { id: 7, categorySlug: "serum", brandSlug: "acme" };
    expect(coversProduct(sale({ scope: "alle" }), p)).toBe(true);
    expect(coversProduct(sale({ scope: "kategori", target: "serum" }), p)).toBe(true);
    expect(coversProduct(sale({ scope: "kategori", target: "krem" }), p)).toBe(false);
    expect(coversProduct(sale({ scope: "merke", target: "acme" }), p)).toBe(true);
    expect(coversProduct(sale({ scope: "varer", target: "3, 7,9" }), p)).toBe(true);
    expect(coversProduct(sale({ scope: "varer", target: "17" }), p)).toBe(false);
    expect(coversProduct(sale({ scope: "kategori", target: "" }), { id: 1, categorySlug: "" })).toBe(false);
  });

  it("gives whole kroner, never below 1 kr and never above the price", () => {
    expect(salePrice(29900, { percent: 20, amountOre: null })).toBe(23900);
    expect(salePrice(29900, { percent: null, amountOre: 5000 })).toBe(24900);
    expect(salePrice(29900, { percent: null, amountOre: 50000 })).toBe(100);
    expect(salePrice(29900, { percent: 95, amountOre: null })).toBe(3000);
    expect(salePrice(100, { percent: 50, amountOre: null })).toBeNull();
    expect(salePrice(29900, { percent: null, amountOre: null })).toBeNull();
  });

  it("takes the best of the running sales", () => {
    const p = { id: 7, categorySlug: "serum", brandSlug: "acme" };
    const best = bestSale(30000, p, [sale({ id: 1, percent: 10 }), sale({ id: 2, scope: "merke", target: "acme", amountOre: 6000 }), sale({ id: 3, scope: "kategori", target: "krem", percent: 50 })]);
    expect(best).toEqual({ priceOre: 24000, saleId: 2 });
    expect(bestSale(30000, p, [sale({ scope: "kategori", target: "krem", percent: 50 })])).toBeNull();
  });

  it("makes the badge", () => {
    expect(saleBadge({ percent: 20, amountOre: null })).toBe("−20 %");
    expect(saleBadge({ percent: null, amountOre: 10000 })).toBe("−100 kr");
  });
});
