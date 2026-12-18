import { describe, expect, it } from "vitest";
import { TRADES } from "@/lib/tenant/trades";
import { guideBySlug, guideForBusiness, tuliUrl } from "./guide-catalog";

describe("the guide for a business's trade (simulering 2026-11-29)", () => {
  it("gives every trade a guide, and never the salon's to those it does not fit", () => {
    for (const t of TRADES) {
      const g = guideForBusiness({ industry: t.industry, trade: t.id });
      expect(g, t.id).toBeDefined();
      if (["personlig-trener", "tatovering", "dyrepleie", "spa", "solstudio", "massasje"].includes(t.id)) expect(g!.slug).not.toBe("kom-i-gang-frisor-og-salong");
    }
  });

  it("opens a trade's own guide by its address, with what the trade starts with", () => {
    const g = guideBySlug("kom-i-gang-solstudio")!;
    expect(g.who).toBe("Solstudio");
    expect(g.modules).not.toContain("booking");
    expect(g.modules).toContain("giftCards");
    expect(guideBySlug("kom-i-gang-handverker")!.modules).toEqual(["pages"]);
    expect(guideBySlug("kom-i-gang-frisor")).toBeUndefined();
  });

  it("keeps the industry's guide for the trades it fits, and for sign-ups before the trades", () => {
    expect(guideForBusiness({ industry: "salong", trade: "barberer" })!.slug).toBe("kom-i-gang-frisor-og-salong");
    expect(guideForBusiness({ industry: "klinikk", trade: "tannlege" })!.slug).toBe("kom-i-gang-klinikk");
    expect(guideForBusiness({ industry: "salong" })!.slug).toBe("kom-i-gang-frisor-og-salong");
  });

  it("uses the same address as the guide on tuli.no, and links there once published", () => {
    expect(guideForBusiness({ industry: "salong", trade: "spa" })!.slug).toBe("kom-i-gang-badstue-og-spa");
    expect(guideForBusiness({ industry: "salong", trade: "tatovering" })!.slug).toBe("kom-i-gang-tatovering-og-piercing");
    expect(guideBySlug("kom-i-gang-badstue-og-spa")!.who).toBe("Badstue og spa");
    expect(tuliUrl("kom-i-gang-badstue-og-spa")).toBe("https://tuli.no/kunnskap/guider/kom-i-gang-badstue-og-spa");
    // «Noe annet» has no guide on tuli.no
    expect(tuliUrl("kom-i-gang-annet")).toBeNull();
  });
});
