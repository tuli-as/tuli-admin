import { describe, expect, it } from "vitest";
import { cleanColumns, cleanElements, cleanRich, parseRich, plainText, safeHref, serializeRich, videoSource } from "./rich-text";

describe("rich text", () => {
  it("reads bold, italics and links", () => {
    expect(parseRich("**Frisør** i _Oslo_ og [kontakt](/kontakt)")).toEqual([{ b: ["Frisør"] }, " i ", { i: ["Oslo"] }, " og ", { a: "/kontakt", c: ["kontakt"] }]);
  });

  it("keeps marks that are not closed as text", () => {
    expect(parseRich("3 * 4 og [ikke lenke")).toEqual(["3 * 4 og [ikke lenke"]);
  });

  it("drops links that are not allowed, but keeps their words", () => {
    expect(plainText("[klikk](javascript:alert)")).toBe("klikk");
    expect(cleanRich("[klikk](//evil.com)", 100)).toBe("klikk");
    expect(cleanRich("[her](https://example.com/a)", 100)).toBe("[her](https://example.com/a)");
  });

  it("goes back and forth without changing", () => {
    const text = "Stjerne \\* og \\[klamme\\] og e\\_post, **fet _og kursiv_**, [lenke](mailto:post@example.no)";
    expect(serializeRich(parseRich(text))).toBe(text);
    expect(plainText(text)).toBe("Stjerne * og [klamme] og e_post, fet og kursiv, lenke");
  });

  it("allows only links the site may show", () => {
    expect(safeHref("/om-oss")).toBe("/om-oss");
    expect(safeHref("https://example.com")).toBe("https://example.com/");
    expect(safeHref("tel:+4712345678")).toBe("tel:+4712345678");
    for (const bad of ["//evil.com", "http://example.com", "javascript:alert(1)", "data:text/html,x", "/a b", "/\\evil"]) expect(safeHref(bad)).toBeNull();
  });

  it("knows YouTube, Vimeo and video files", () => {
    expect(videoSource("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toEqual({ kind: "youtube", src: "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ" });
    expect(videoSource("https://youtu.be/dQw4w9WgXcQ")?.kind).toBe("youtube");
    expect(videoSource("https://vimeo.com/76979871")).toEqual({ kind: "vimeo", src: "https://player.vimeo.com/video/76979871?dnt=1" });
    expect(videoSource("https://x.public.blob.vercel-storage.com/nettside/video/a.mp4")?.kind).toBe("fil");
    expect(videoSource("https://example.com/page")).toBeNull();
    expect(videoSource("http://youtu.be/dQw4w9WgXcQ")).toBeNull();
  });

  it("cleans elements: only allowed buttons, pictures and videos", () => {
    const link = (href: string) => (href === "/kontakt" || href.startsWith("https://") ? href : null);
    const picture = (v: unknown) => (typeof v === "string" && v.startsWith("https://") ? v : undefined);
    const out = cleanElements(
      [
        { id: "a", kind: "knapp", label: "Kontakt", href: "javascript:alert(1)" },
        { id: "b", kind: "bilde", src: "javascript:x" },
        { id: "c", kind: "video", url: "https://example.com" },
        { id: "d", kind: "tekst", text: "[x](//evil)", look: { align: "midten", font: "comic" } },
        { id: "e", kind: "skript" },
      ],
      link,
      picture
    );
    expect(out).toEqual([
      { id: "a", kind: "knapp", label: "Kontakt", href: "", variant: undefined },
      // A picture that is not allowed is kept empty, so a new one can be chosen (visitors see nothing)
      { id: "b", kind: "bilde", src: "", alt: undefined, credit: undefined, size: undefined },
      { id: "c", kind: "video", url: "" },
      { id: "d", kind: "tekst", text: "x", look: { align: "midten", font: undefined, size: undefined } },
    ]);
  });

  it("cleans cards: rich title and text, an allowed link and picture, nothing else", () => {
    const link = (href: string) => (href === "/kontakt" || href.startsWith("https://") ? href : null);
    const picture = (v: unknown) => (typeof v === "string" && v.startsWith("https://") ? v : undefined);
    const [ok, bad] = cleanElements(
      [
        { id: "k1", kind: "kort", title: "**Hår**", text: "Klipp og farge", image: "https://bilde.no/a.jpg", alt: "Salongen", href: "/kontakt", looks: { title: { size: "xl" } } },
        { id: "k2", kind: "kort", title: "x", image: "javascript:x", href: "javascript:alert(1)", onclick: "alert(1)" },
      ],
      link,
      picture
    )!;
    expect(ok).toEqual({ id: "k1", kind: "kort", title: "**Hår**", text: "Klipp og farge", image: "https://bilde.no/a.jpg", alt: "Salongen", credit: undefined, href: "/kontakt", looks: { title: { size: "xl", font: undefined, align: undefined } } });
    expect(bad).toEqual({ id: "k2", kind: "kort", title: "x", text: undefined, image: undefined, alt: undefined, credit: undefined, href: undefined, looks: undefined });
  });

  it("allows two, three or four columns, nothing else", () => {
    expect([2, 3, 1, 4, 5, "2", undefined].map(cleanColumns)).toEqual([2, 3, undefined, 4, undefined, undefined, undefined]);
  });

  it("keeps a list's points and its look, and a card's own parts (Ryan 2026-11-26)", () => {
    const link = (h: string) => (h === "/kontakt" ? h : null);
    const pic = (v: unknown) => (typeof v === "string" && v.startsWith("/") ? v : undefined);
    const [list, card, plain, over] = cleanElements(
      [
        { id: "l", kind: "liste", style: "steg", items: [{ title: "**Først**", text: "Vi snakker" }, { text: "" }] },
        { id: "k", kind: "kort", title: "Ola", image: "/a.jpg", href: "/kontakt", cta: "Ta  kontakt", subtitle: "Daglig leder", more: "Mer", open: true, shape: "staende" },
        { id: "k2", kind: "kort", title: "Uten lenke", cta: "Les", open: "ja", shape: "rund" },
        { id: "t", kind: "tekst", text: "Om oss", look: { tag: "over" } },
      ],
      link,
      pic
    )!;
    expect(list).toEqual({ id: "l", kind: "liste", style: "steg", items: [{ title: "**Først**", text: "Vi snakker" }, { title: undefined, text: "" }] });
    expect(card).toMatchObject({ cta: "Ta kontakt", subtitle: "Daglig leder", more: "Mer", open: true, shape: "staende" });
    // No link: no words for it; only true and the known shapes
    expect(plain).toMatchObject({ cta: undefined, open: undefined, shape: undefined });
    expect(over).toMatchObject({ look: { tag: "over" } });
  });
});
