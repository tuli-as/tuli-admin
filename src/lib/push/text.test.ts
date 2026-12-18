import { describe, expect, it } from "vitest";
import { bookingText, cancelText, change, courseText, driftMirrorText, customerText, eveningText, expiringText, giftCardText, isTuliNoKind, morningText, notSentText, orderText, periodText, pushAllowed, recordText, stockText, tuliNoText } from "./text";
import { ADMIN_PUSH_KINDS, areaOfKind, channelOfKind, driftKindOf, kindsForModules, urgencyForTime } from "./kinds";

// Intl writes non-breaking spaces in amounts
const plain = <T extends { body: string }>(t: T) => ({ ...t, body: t.body.replace(/[\u00a0\u202f]/g, " ") });

describe("the text of a push notification", () => {
  it("has the kind, number, amount and time, never a name or a service", () => {
    expect(plain(orderText(1042, 124900))).toEqual({ body: "Ny ordre #1042 · 1 249 kr", href: "/admin/ordrer/1042" });
    expect(plain(giftCardText(7, 50000)).body).toBe("Gavekort solgt · 500 kr");
    const b = bookingText(3, new Date("2026-12-03T13:00:00Z"));
    expect(b.body).toMatch(/^Ny time · /);
    expect(b.body).toContain("14");
    expect(b.href).toBe("/admin/booking/time/3");
    expect(courseText(9)).toEqual({ body: "Ny påmelding på et kurs", href: "/admin/kurs/9" });
    expect(customerText(true).body).toBe("Nytt medlem i kundeklubben");
    expect(customerText(false).body).toBe("Ny kunde");
  });

  it("from tuli.no, never the message, and only a safe conversation id in the address", () => {
    expect(tuliNoText("menneske", "abc_123").href).toBe("/drift/henvendelser/chat/abc_123");
    expect(tuliNoText("chat", "../x").href).toBe("/drift/henvendelser");
    expect(isTuliNoKind("chat")).toBe(true);
    expect(isTuliNoKind("toString")).toBe(false);
  });
});

describe("who gets push", () => {
  it("only Tuli's own addresses until it is opened for all", () => {
    expect(pushAllowed("test+sim-hudklinikk@tuli.no", [], false)).toBe(true);
    expect(pushAllowed("eier@lindehud.no", ["test@tuli.no"], false)).toBe(false);
    expect(pushAllowed("eier@lindehud.no", [], true)).toBe(true);
  });

  it("by the same areas as the admin", () => {
    expect(areaOfKind("ordre")).toBe("salg");
    expect(areaOfKind("time")).toBe("timer");
    expect(areaOfKind("kunde")).toBe("kunder");
    expect(areaOfKind("kveld")).toBe("statistikk");
    expect(areaOfKind("avbestilling")).toBe("timer");
    expect(new Set(ADMIN_PUSH_KINDS.map((k) => k.id)).size).toBe(ADMIN_PUSH_KINDS.length);
  });

  it("only the kinds of the functions the business has", () => {
    const hairdresser = kindsForModules({ booking: true, giftCards: true }).map((k) => k.id);
    expect(hairdresser).toContain("avbestilling");
    expect(hairdresser).toContain("kveld");
    expect(hairdresser).not.toContain("kurs");
    expect(hairdresser).not.toContain("ordre");
    expect(kindsForModules({ shop: true }).map((k) => k.id)).toEqual(expect.arrayContaining(["ordre", "ikke-sendt", "lager", "kunde", "kveld"]));
  });

  it("on the Android channel of its kind, so the reports can be silenced alone", () => {
    expect(channelOfKind("ordre")).toBe("salg");
    expect(channelOfKind("kveld")).toBe("rapporter");
    expect(channelOfKind("morgen")).toBe("rapporter");
  });

  it("through Focus only when a time is close", () => {
    const now = Date.parse("2026-12-01T08:00:00Z");
    expect(urgencyForTime(new Date(now + 2 * 3_600_000), 3, now)).toBe("time-sensitive");
    expect(urgencyForTime(new Date(now + 5 * 3_600_000), 3, now)).toBe("active");
    expect(urgencyForTime(new Date(now - 3_600_000), 24, now)).toBe("active");
  });
});

describe("the reports and the smart notifications", () => {
  it("say the numbers, never a customer", () => {
    expect(plain(eveningText({ salesOre: 435000, visits: 212, bookings: 9 })).body).toBe("I dag: 4 350 kr i salg · 212 besøk på nettsiden · 9 timer");
    expect(plain(eveningText({ salesOre: 0, visits: 1, bookings: null })).body).toBe("I dag: 0 kr i salg · 1 besøk på nettsiden");
    expect(plain(periodText("Uken som gikk", { salesOre: 1240000, prevSalesOre: 1050000, visits: 1530, prevVisits: 1600 })).body).toBe("Uken som gikk: 12 400 kr (+18 %) · 1 530 besøk (−4 %)");
    expect(change(5, 0)).toBe("");
    expect(plain(morningText(9, new Date("2026-12-01T08:00:00Z"))).body).toBe("I dag: 9 timer, første kl. 09:00");
    expect(morningText(1, new Date("2026-12-01T08:00:00Z")).body).toMatch(/^I dag: 1 time,/);
    expect(notSentText([12])).toEqual({ body: "Ordre #12 er ikke sendt ennå, betalt for et døgn siden", href: "/admin/ordrer/12" });
    expect(notSentText([12, 13]).body).toBe("2 ordrer er ikke sendt ennå, betalt for et døgn siden");
    expect(stockText(4, "Lynghonning", 0)).toEqual({ body: "Utsolgt: Lynghonning", href: "/admin/produkter/4" });
    expect(stockText(4, "Lynghonning", 2).body).toBe("Lite igjen: Lynghonning (2 igjen)");
    expect(plain(expiringText(3, 225000, 14)).body).toBe("3 gavekort går ut om 14 dager · 2 250 kr til gode");
    expect(plain(recordText(1240000)).body).toMatch(/^Rekorddag: 12 400 kr/);
    expect(cancelText(5, new Date("2026-12-01T09:00:00Z")).body).toMatch(/^Avbestilt time · /);
  });
});

describe("the businesses' notifications in drift", () => {
  it("sales, bookings and customers, with the business's name, and the tap opens it in drift", () => {
    expect(driftKindOf("ordre")).toBe("bedrift-salg");
    expect(driftKindOf("gavekort")).toBe("bedrift-salg");
    expect(driftKindOf("time")).toBe("bedrift-bestilling");
    expect(driftKindOf("kurs")).toBe("bedrift-bestilling");
    expect(driftKindOf("kunde")).toBe("bedrift-kunde");
    expect(driftKindOf("kveld")).toBeNull();
    expect(driftKindOf("lager")).toBeNull();
    expect(plain(driftMirrorText("Linde Hudklinikk", "linde", orderText(1042, 124900)))).toEqual({ body: "Linde Hudklinikk: Ny ordre #1042 · 1 249 kr", href: "/drift/bedrifter/linde" });
  });
});
