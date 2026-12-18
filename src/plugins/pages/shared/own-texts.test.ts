import { describe, expect, it } from "vitest";
import { ownTextFor, withHeadings } from "./own-texts";

describe("withHeadings", () => {
  it("gives headings an id without the number, and lists them", () => {
    const { html, toc } = withHeadings("<h2>1. Avtalen</h2><p>a</p><h2>2. Priser &amp; frakt</h2><h2>3. <strong>Angrerett</strong></h2><h2>4. Klager</h2>");
    expect(html).toContain('<h2 id="avtalen">1. Avtalen</h2><p>a</p>');
    expect(html).toContain('<h2 id="angrerett">3. <strong>Angrerett</strong></h2>');
    expect(toc.map((t) => t.title)).toEqual(["1. Avtalen", "2. Priser & frakt", "3. Angrerett", "4. Klager"]);
  });
  it("never uses an id twice", () => {
    expect(withHeadings("<h2>Frakt</h2><h2>Frakt</h2><h2>1.</h2><h2>2.</h2>").toc.map((t) => t.id)).toEqual(["frakt", "frakt-2", "del", "del-2"]);
  });
  it("has no list in a short text, and leaves the rest alone", () => {
    expect(withHeadings("<h2>Kort</h2><h3>Under</h3>")).toEqual({ html: '<h2 id="kort">Kort</h2><h3>Under</h3>', toc: [] });
    expect(withHeadings("<p>$1 og $&</p>").html).toBe("<p>$1 og $&</p>");
  });
});

it("only the terms and the privacy policy can be replaced", () => {
  expect(ownTextFor("personvern")?.title).toBe("Personvernerklæring");
  expect(ownTextFor("salgsbetingelser")).toBeTruthy();
  for (const slug of ["kasse", "konto", "", undefined]) expect(ownTextFor(slug)).toBeUndefined();
});
