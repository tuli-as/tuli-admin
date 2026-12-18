import { describe, expect, it } from "vitest";
import { allLest, MAKS_LESTE, MAKS_VARSLER, markLest, parseLest, serializeLest, sortVarsler, type LestStatus, type Varsel } from "./types";

const v = (id: string, at: string): Varsel => ({ id, kind: "ordre", title: id, at });
const none: LestStatus = { since: null, ids: [] };

describe("notifications", () => {
  it("puts the newest first and counts what came after «since»", () => {
    const list = sortVarsler([v("a", "2026-11-20T10:00:00Z"), v("c", "2026-11-27T09:00:00Z"), v("b", "2026-11-25T12:00:00Z")], { since: "2026-11-24T00:00:00Z", ids: [] });
    expect(list.items.map((x) => x.id)).toEqual(["c", "b", "a"]);
    expect(list.items.map((x) => x.read)).toEqual([false, false, true]);
    expect(list.unread).toBe(2);
  });

  it("counts everything as unread for someone who has read nothing", () => {
    expect(sortVarsler([v("a", "2026-11-20T10:00:00Z"), v("b", "2026-11-25T12:00:00Z")], none).unread).toBe(2);
  });

  it("reads one notification at a time, by its id", () => {
    const lest = markLest(none, "b");
    const list = sortVarsler([v("a", "2026-11-20T10:00:00Z"), v("b", "2026-11-25T12:00:00Z")], lest);
    expect(list.unread).toBe(1);
    expect(list.items.find((x) => x.id === "b")?.read).toBe(true);
    expect(markLest(lest, "b")).toBe(lest);
  });

  it("reads everything with «Merk alle som lest»", () => {
    expect(sortVarsler([v("a", "2026-11-20T10:00:00Z")], allLest(new Date("2026-11-28T00:00:00Z"))).unread).toBe(0);
  });

  it("reads what was stored before (a bare date) and what is stored now", () => {
    expect(parseLest("2026-11-24T00:00:00.000Z")).toEqual({ since: "2026-11-24T00:00:00.000Z", ids: [] });
    const status = markLest({ since: "2026-11-24T00:00:00.000Z", ids: [] }, "ordre-7");
    expect(parseLest(serializeLest(status))).toEqual(status);
    expect(parseLest("tull")).toEqual(none);
    expect(parseLest(null)).toEqual(none);
  });

  it("keeps the newest MAKS_LESTE ids", () => {
    let status: LestStatus = { since: null, ids: [] };
    for (let i = 0; i < MAKS_LESTE + 5; i++) status = markLest(status, `n${i}`);
    expect(status.ids).toHaveLength(MAKS_LESTE);
    expect(status.ids[0]).toBe("n5");
  });

  it("keeps at most MAKS_VARSLER, the newest", () => {
    const many = Array.from({ length: MAKS_VARSLER + 5 }, (_, i) => v(`n${i}`, new Date(Date.UTC(2026, 10, 1) + i * 3_600_000).toISOString()));
    const list = sortVarsler(many, none);
    expect(list.items).toHaveLength(MAKS_VARSLER);
    expect(list.items[0].id).toBe(`n${MAKS_VARSLER + 4}`);
    expect(list.unread).toBe(MAKS_VARSLER);
  });
});
