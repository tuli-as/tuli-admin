import { describe, expect, it } from "vitest";
import { redirectFor, redirectProblems } from "./redirects";

const list = [
  { from: "/sort/:slug", to: "/produkter/:slug" },
  { from: "/salgsvilkar", to: "/salgsbetingelser" },
  { from: "/evil", to: "//evil.example" },
  { from: "/products/krem%C2%AE", to: "/produkter/krem" },
  { from: "/collections/:c/products/:p", to: "/products/:p" },
  { from: "/products/:rest*", to: "/produkter" },
  { from: "/pages/ansikt", to: "/produkter?gruppe=ansikt" },
  { from: "/img/:path*", to: "/bedrift/img/:path*" },
  { from: "/flytt/:path*", to: "/:path*" },
];

describe("redirects", () => {
  it("sends old addresses on, with the parts of the address", () => {
    expect(redirectFor("/sort/lynghonning", list)).toBe("/produkter/lynghonning");
    expect(redirectFor("/salgsvilkar/", list)).toBe("/salgsbetingelser");
    expect(redirectFor("/collections/sommer/products/krem", list)).toBe("/products/krem");
  });
  it("leaves other addresses, and never sends off the site", () => {
    expect(redirectFor("/sort", list)).toBeNull();
    expect(redirectFor("/sort/a/b", list)).toBeNull();
    expect(redirectFor("/produkter", list)).toBeNull();
    expect(redirectFor("/evil", list)).toBeNull();
    expect(redirectFor("/flytt//evil.example", list)).toBeNull();
    expect(redirectFor("/flytt/\\evil.example", list)).toBeNull();
    expect(redirectFor("/x", undefined)).toBeNull();
  });
  it("uses the first that fits, whatever the case and the encoding", () => {
    expect(redirectFor("/products/krem%C2%AE", list)).toBe("/produkter/krem");
    expect(redirectFor("/Products/Krem%c2%ae", list)).toBe("/produkter/krem");
    expect(redirectFor("/products/%", list)).toBe("/produkter");
  });
  it("takes the rest of the address with «*», also when there is none", () => {
    expect(redirectFor("/products/a/b", list)).toBe("/produkter");
    expect(redirectFor("/products", list)).toBe("/produkter");
    expect(redirectFor("/img/a/b.webp", list)).toBe("/bedrift/img/a/b.webp");
    expect(redirectFor("/flytt/om-oss", list)).toBe("/om-oss");
  });
  it("keeps the visitor's ?… and the new address's own", () => {
    expect(redirectFor("/sort/lyng", list, "?a=b")).toBe("/produkter/lyng?a=b");
    expect(redirectFor("/pages/ansikt", list, "?utm_source=google&gruppe=x")).toBe("/produkter?utm_source=google&gruppe=ansikt");
    expect(redirectFor("/pages/ansikt", list)).toBe("/produkter?gruppe=ansikt");
  });
  it("sends files on to a picture store, and nowhere else", () => {
    const store = "https://abc123.public.blob.vercel-storage.com";
    const files = [
      { from: "/gammel/img/:path*", to: `${store}/nettside/filer/img/:path*` },
      { from: "/logo.png", to: `${store}/nettside/logo.png` },
      { from: "/ut", to: "https://evil.example/x" },
      { from: "/ut2", to: "https://public.blob.vercel-storage.com.evil.example/x" },
      { from: "/ut3/:path*", to: `${store}/:path*` },
    ];
    expect(redirectFor("/gammel/img/a/b.webp", files)).toBe(`${store}/nettside/filer/img/a/b.webp`);
    expect(redirectFor("/logo.png", files, "?v=2")).toBe(`${store}/nettside/logo.png?v=2`);
    expect(redirectFor("/ut", files)).toBeNull();
    expect(redirectFor("/ut2", files)).toBeNull();
    expect(redirectFor("/ut3//evil.example", files)).toBeNull();
    expect(redirectProblems(files)).toHaveLength(2);
  });
  it("never sends an address to itself", () => {
    expect(redirectFor("/om-oss", [{ from: "/Om-Oss", to: "/om-oss" }])).toBeNull();
  });
});

describe("redirectProblems", () => {
  it("finds what would not work", () => {
    expect(redirectProblems(list.filter((r) => r.from !== "/evil"))).toEqual([]);
    expect(redirectProblems(list)).toHaveLength(1);
    expect(redirectProblems({})).toHaveLength(1);
    expect(redirectProblems([{ from: "/a", to: "/b" }, { from: "/A/", to: "/c" }])).toHaveLength(1);
    expect(redirectProblems([{ from: "/a/:x", to: "/b/:y" }])).toHaveLength(1);
    expect(redirectProblems([{ from: "/a?b=c", to: "/b" }, { from: "a", to: "/b" }])).toHaveLength(2);
  });
});
