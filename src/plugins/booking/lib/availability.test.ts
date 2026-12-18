import { describe, expect, it } from "vitest";
import { freeSlots, pickResources, type AvailabilityInput } from "./availability";
import { osloToUtc } from "@/lib/booking/time";

// Monday 11 January 2027, winter time (UTC+1)
const DAY = "2027-01-11";
const at = (h: number, m = 0) => osloToUtc(DAY, h * 60 + m);
const times = (input: AvailabilityInput) => freeSlots(input).map((s) => `${String(Math.floor(s.minutes / 60)).padStart(2, "0")}:${String(s.minutes % 60).padStart(2, "0")}`);

function base(over: Partial<AvailabilityInput> = {}): AvailabilityInput {
  return {
    fromDate: DAY,
    toDate: DAY,
    durationMin: 30,
    bufferMin: 0,
    staff: [{ id: 1, hours: [{ weekday: 1, startMin: 9 * 60, endMin: 11 * 60 }] }],
    busy: new Map(),
    requirements: [],
    closedDays: new Set(),
    earliest: new Date("2027-01-01T00:00:00Z"),
    stepMin: 30,
    ...over,
  };
}

describe("freeSlots", () => {
  it("steps through working hours; the treatment must end inside them", () => {
    expect(times(base())).toEqual(["09:00", "09:30", "10:00", "10:30"]);
  });
  it("other weekdays and closed days give nothing", () => {
    expect(times(base({ fromDate: "2027-01-12", toDate: "2027-01-12" }))).toEqual([]);
    expect(times(base({ closedDays: new Set([DAY]) }))).toEqual([]);
  });
  it("a booking takes the staff member, including its buffer", () => {
    // 09:30–10:00 plus 10 min buffer = busy until 10:10
    const busy = new Map([[1, [{ start: at(9, 30), end: at(10, 10) }]]]);
    expect(times(base({ busy, stepMin: 10 }))).toEqual(["09:00", "10:10", "10:20", "10:30"]);
  });
  it("this service's buffer must also fit before the next booking", () => {
    const busy = new Map([[1, [{ start: at(10), end: at(10, 30) }]]]);
    // 30 min + 15 min buffer: 09:30 would run into 10:00
    expect(times(base({ busy, bufferMin: 15 }))).toEqual(["09:00", "10:30"]);
  });
  it("lunch: two periods on the same day", () => {
    const staff = [{ id: 1, hours: [{ weekday: 1, startMin: 9 * 60, endMin: 10 * 60 }, { weekday: 1, startMin: 11 * 60, endMin: 12 * 60 }] }];
    expect(times(base({ staff }))).toEqual(["09:00", "09:30", "11:00", "11:30"]);
  });
  it("vakter: only the dates and times opened, not the weekly hours", () => {
    const staff = [{ id: 1, hours: [{ weekday: 1, startMin: 9 * 60, endMin: 11 * 60 }], shifts: [{ day: DAY, startMin: 14 * 60, endMin: 15 * 60 }] }];
    expect(times(base({ staff }))).toEqual(["14:00", "14:30"]);
    // Tuesday has a shift although the weekly hours have none; Monday the week after has none
    const tue = [{ id: 1, hours: [], shifts: [{ day: "2027-01-12", startMin: 10 * 60, endMin: 11 * 60 }] }];
    expect(times(base({ staff: tue, fromDate: "2027-01-12", toDate: "2027-01-12" }))).toEqual(["10:00", "10:30"]);
    expect(times(base({ staff: tue, fromDate: "2027-01-18", toDate: "2027-01-18" }))).toEqual([]);
  });
  it("vakter: no shifts means no times, and closed days still win", () => {
    expect(times(base({ staff: [{ id: 1, hours: [{ weekday: 1, startMin: 9 * 60, endMin: 11 * 60 }], shifts: [] }] }))).toEqual([]);
    const staff = [{ id: 1, hours: [], shifts: [{ day: DAY, startMin: 9 * 60, endMin: 10 * 60 }] }];
    expect(times(base({ staff, closedDays: new Set([DAY]) }))).toEqual([]);
  });
  it("one on vakter and one on weekly hours, side by side", () => {
    const staff = [
      { id: 1, hours: [{ weekday: 1, startMin: 9 * 60, endMin: 10 * 60 }] },
      { id: 2, hours: [], shifts: [{ day: DAY, startMin: 9 * 60 + 30, endMin: 10 * 60 + 30 }] },
    ];
    expect(freeSlots(base({ staff })).map((s) => [s.minutes, s.staffIds])).toEqual([
      [540, [1]],
      [570, [1, 2]],
      [600, [2]],
    ]);
  });
  it("own length per person: the longer one needs the time and the machine for longer", () => {
    // 1 does it in 30 min, 2 in 60; both work 09–11, a booking for 2 starts 10:30
    const staff = [
      { id: 1, hours: [{ weekday: 1, startMin: 9 * 60, endMin: 11 * 60 }] },
      { id: 2, hours: [{ weekday: 1, startMin: 9 * 60, endMin: 11 * 60 }], durationMin: 60 },
    ];
    const busy = new Map([[2, [{ start: at(10, 30), end: at(11) }]]]);
    expect(freeSlots(base({ staff, busy })).map((s) => [s.minutes, s.staffIds])).toEqual([
      [540, [1, 2]],
      [570, [1, 2]],
      [600, [1]],
      [630, [1]],
    ]);
    // A laser taken 10:00–10:30: 2 cannot start at 09:30 (would run to 10:30), 1 can
    const requirements = [{ kind: "Laser", resources: [{ id: 7, busy: [{ start: at(10), end: at(10, 30) }] }] }];
    expect(freeSlots(base({ staff, requirements })).map((s) => [s.minutes, s.staffIds])).toEqual([
      [540, [1, 2]],
      [570, [1]],
      [630, [1]],
    ]);
  });
  it("minimum notice: nothing before earliest", () => {
    expect(times(base({ earliest: at(9, 45) }))).toEqual(["10:00", "10:30"]);
  });
  it("needs a free resource of each kind", () => {
    const requirements = [{ kind: "Laser", resources: [{ id: 7, busy: [{ start: at(9), end: at(10) }] }] }];
    expect(times(base({ requirements }))).toEqual(["10:00", "10:30"]);
  });
  it("two lasers: free while one of them is", () => {
    const requirements = [
      { kind: "Laser", resources: [{ id: 7, busy: [{ start: at(9), end: at(10) }] }, { id: 8, busy: [] }] },
    ];
    expect(times(base({ requirements }))).toEqual(["09:00", "09:30", "10:00", "10:30"]);
    expect(pickResources(requirements, at(9), at(9, 30))).toEqual([8]);
    expect(pickResources(requirements, at(10), at(10, 30))).toEqual([7]);
  });
  it("lists the staff free at each time", () => {
    const staff = [
      { id: 1, hours: [{ weekday: 1, startMin: 9 * 60, endMin: 10 * 60 }] },
      { id: 2, hours: [{ weekday: 1, startMin: 9 * 60 + 30, endMin: 10 * 60 + 30 }] },
    ];
    const busy = new Map([[1, [{ start: at(9, 30), end: at(10) }]]]);
    expect(freeSlots(base({ staff, busy })).map((s) => [s.minutes, s.staffIds])).toEqual([
      [540, [1]],
      [570, [2]],
      [600, [2]],
    ]);
  });
  it("summer time: the skipped hour is never offered", () => {
    // Sunday 28 March 2027, 01:00–04:00 Oslo
    const staff = [{ id: 1, hours: [{ weekday: 7, startMin: 60, endMin: 240 }] }];
    const slots = freeSlots(base({ fromDate: "2027-03-28", toDate: "2027-03-28", staff }));
    expect(slots.map((s) => s.minutes)).toEqual([60, 90, 180, 210]);
  });
});
