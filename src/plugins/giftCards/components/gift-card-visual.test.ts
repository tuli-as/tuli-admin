import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import GiftCardVisual from "./GiftCardVisual";

const card = (props: Partial<Parameters<typeof GiftCardVisual>[0]>) =>
  renderToStaticMarkup(createElement(GiftCardVisual, { brand: "Linde", amountOre: 100000, ...props }));

describe("the gift card", () => {
  it("looks as before, when the name was written in the code", () => {
    const html = card({ codeFormat: "LINDE-XXXX-XXXX" });
    expect(html).toContain('<p class="font-serif leading-none tracking-wide text-3xl md:text-4xl">LINDE</p>');
    expect(html).toContain(">LINDE-••••-••••</p>");
  });

  it("has the business's own name and code", () => {
    const html = card({ brand: "Blekk og Nål Tatovering", codeFormat: "BLEKKOGN-XXXX-XXXX" });
    expect(html).toContain(">BLEKK OG NÅL TATOVERING</p>");
    expect(html).toContain(">BLEKKOGN-••••-••••</p>");
    expect(html).not.toContain("LINDE");
  });

  it("shows the code when there is one", () => {
    const html = card({ code: "LINDE-7KQ4-M2XP" });
    expect(html).toContain(">LINDE-7KQ4-M2XP</p>");
    expect(html).not.toContain("••••");
  });
});
