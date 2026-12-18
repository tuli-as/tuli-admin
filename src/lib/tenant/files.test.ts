import { describe, expect, it } from "vitest";
import { mapProblems, swapInText, swapInValue, typeOf } from "./files";

const store = "https://abc123.public.blob.vercel-storage.com/nettside/filer";
const map = { "/images/a.jpg": `${store}/images/a.jpg`, "/img/logo.svg": `${store}/img/logo.svg`, "/img/logo.svg.png": `${store}/img/logo.svg.png` };

describe("swapInText", () => {
  it("swaps whole addresses, in any text", () => {
    expect(swapInText("/images/a.jpg", map)).toBe(`${store}/images/a.jpg`);
    expect(swapInText("![Bilde](/images/a.jpg) og <img src=\"/img/logo.svg\">.", map)).toBe(`![Bilde](${store}/images/a.jpg) og <img src="${store}/img/logo.svg">.`);
    expect(swapInText("Se /images/a.jpg.", map)).toBe(`Se ${store}/images/a.jpg.`);
    expect(swapInText("/images/a.jpg?v=2", map)).toBe(`${store}/images/a.jpg?v=2`);
    expect(swapInText("/img/logo.svg.png", map)).toBe(`${store}/img/logo.svg.png`);
  });
  it("leaves parts of other addresses, and other sites", () => {
    for (const same of ["/b/images/a.jpg", "/images/a.jpg.webp", "/images/a.jpgx", "https://annen.no/images/a.jpg", `${store}/images/a.jpg`]) expect(swapInText(same, map, ["https://min.no"])).toBe(same);
  });
  it("swaps the business's own full addresses", () => {
    expect(swapInText("https://min.no/images/a.jpg", map, ["https://min.no"])).toBe(`${store}/images/a.jpg`);
  });
  it("does nothing the second time", () => {
    const once = swapInText("/images/a.jpg", map, ["https://min.no"]);
    expect(swapInText(once, map, ["https://min.no"])).toBe(once);
  });
});

describe("swapInValue", () => {
  it("goes through lists and JSON, and leaves everything else", () => {
    const at = new Date();
    expect(swapInValue({ a: ["/images/a.jpg", 2, null], b: { c: "tekst", d: true }, at }, map)).toEqual({ a: [`${store}/images/a.jpg`, 2, null], b: { c: "tekst", d: true }, at });
  });
});

describe("mapProblems and typeOf", () => {
  it("refuses addresses elsewhere", () => {
    expect(mapProblems(map)).toEqual([]);
    expect(mapProblems({ "/honning/favicon.png": "/tuli/blomst.png" })).toEqual([]);
    expect(mapProblems({ "/a.jpg": "https://evil.example/a.jpg", "a.jpg": "/b.jpg", "/mappe": "/b.jpg", "/c.jpg": "//evil.example/c.jpg" })).toHaveLength(4);
    expect(mapProblems({})).toHaveLength(1);
  });
  it("knows pictures and videos, not pages and fonts", () => {
    expect(typeOf("a.WEBP")).toBe("image/webp");
    expect(typeOf("a.html")).toBeNull();
    expect(typeOf("a.woff2")).toBeNull();
  });
});
