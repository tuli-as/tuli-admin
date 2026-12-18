"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

// A time for the shifts (Ryan 2026-11-30: «kan vi gjøre nedtrekks menyene bedre?» and «Det må være mulig å skrive
// også - dersom minuttene ikke er ett rundt tall»). A field you can type in (11:20, 1120, 11.20 or 11), and a small
// panel that opens with it: the hours as a grid and the minutes as four buttons, two taps for any time. The arrow
// keys move it 15 minutes, Enter or leaving the field keeps what was typed, Esc puts it back and closes.

const pad = (n: number) => String(n).padStart(2, "0");
const clock = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const HOURS = Array.from({ length: 18 }, (_, i) => i + 6); // 06–23
const QUARTERS = [0, 15, 30, 45];

/** «11:20», «11.20», «1120», «920», «11» → minutes after midnight; null when it is not a time */
export function parseClock(input: string): number | null {
  const t = input.trim().replace(/[.,]/g, ":");
  let h: number;
  let m: number;
  let match: RegExpMatchArray | null;
  if ((match = t.match(/^(\d{1,2}):(\d{1,2})$/))) [h, m] = [Number(match[1]), Number(match[2])];
  else if ((match = t.match(/^(\d{1,2})(\d{2})$/))) [h, m] = [Number(match[1]), Number(match[2])];
  else if ((match = t.match(/^(\d{1,2})$/))) [h, m] = [Number(match[1]), 0];
  else return null;
  if (m > 59 || h > 24 || (h === 24 && m > 0)) return null;
  return h * 60 + m;
}

export default function TimePicker({
  label,
  value,
  onChange,
  muted = false,
}: {
  label: string;
  value: number;
  onChange: (minutes: number) => void;
  /** A break: dashed, so it does not look like working time */
  muted?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  // Where the panel sits from the field's left edge, so it stays on the screen (simulering 2026-12-01: on a
  // phone the start time's panel began 60 px outside the left edge, and 06 could not be tapped)
  const [shift, setShift] = useState(0);
  // What is in the field while typing; null = show the value
  const [draft, setDraft] = useState<string | null>(null);
  const [wrong, setWrong] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const panelId = useId();
  const hour = Math.floor(value / 60);
  const minute = value % 60;
  // A time off the quarter (11:20) keeps its own minute as a choice
  const minutes = QUARTERS.includes(minute) ? QUARTERS : [...QUARTERS, minute].sort((a, b) => a - b);

  /** Keeps what was typed when it is a time; otherwise the field goes back to the value */
  const commit = () => {
    if (draft === null) return;
    const parsed = parseClock(draft);
    if (parsed !== null) onChange(parsed);
    setWrong(parsed === null && draft.trim() !== "");
    setDraft(null);
  };

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  const show = () => {
    // Open upwards when there is not room below (the save bar and the phone's tabs sit at the bottom),
    // and towards the left when it would run past the right edge of the screen
    const rect = field.current?.getBoundingClientRect();
    if (rect) {
      setUp(window.innerHeight - rect.bottom < 300 && rect.top > 300);
      const width = Math.min(272, window.innerWidth - 16);
      setShift(Math.max(8 - rect.left, Math.min(0, window.innerWidth - 8 - width - rect.left)));
    }
    setOpen(true);
  };

  const pick = (minutes: number, close: boolean) => {
    onChange(minutes);
    setDraft(null);
    setWrong(false);
    if (close) setOpen(false);
  };

  const cell = "h-9 rounded-lg text-sm tabular-nums transition-colors";
  const on = "bg-[#282118] text-white";
  const off = "hover:bg-secondary";

  return (
    <div ref={root} className="relative">
      <div
        className={`inline-flex h-10 items-center rounded-xl border pl-3 ${muted ? "border-dashed bg-transparent" : "bg-background"} ${
          wrong ? "border-destructive" : open ? "border-foreground/40 ring-2 ring-foreground/10" : "hover:border-foreground/30"
        }`}
      >
        <input
          ref={field}
          type="text"
          role="combobox"
          inputMode="numeric"
          autoComplete="off"
          aria-label={label}
          aria-invalid={wrong || undefined}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          value={draft ?? clock(value)}
          onFocus={(e) => {
            e.currentTarget.select();
            show();
          }}
          onClick={(e) => {
            // A tap on a field that has the focus already: what is typed replaces the time, not joins it
            // (simulering 2026-12-01: «1600» typed after the time became 11:15)
            if (draft === null) e.currentTarget.select();
            if (!open) show();
          }}
          // A double tap selects one word («16» of 16:00); the whole time instead, so typing replaces it
          onDoubleClick={(e) => e.currentTarget.select()}
          onChange={(e) => {
            setDraft(e.target.value);
            setWrong(false);
          }}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
              setOpen(false);
            } else if (e.key === "Escape") {
              setDraft(null);
              setWrong(false);
              setOpen(false);
            } else if (e.key === "Tab") {
              setOpen(false);
            } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
              e.preventDefault();
              const base = draft !== null ? (parseClock(draft) ?? value) : value;
              const next = base + (e.key === "ArrowUp" ? 15 : -15);
              if (next >= 0 && next <= 24 * 60) pick(next, false);
            }
          }}
          className="w-[3.25rem] bg-transparent text-base tabular-nums outline-none sm:text-sm"
        />
        <button
          type="button"
          tabIndex={-1}
          aria-hidden
          onClick={() => (open ? setOpen(false) : field.current?.focus())}
          className="grid h-full place-items-center pr-2.5 pl-1 text-foreground/50"
        >
          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
      </div>
      {wrong && <p className="absolute top-full left-0 mt-1 text-xs whitespace-nowrap text-destructive">Skriv for eksempel 11:20</p>}

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label={label}
          // Taps in the panel keep the focus in the field, so typing and tapping can be mixed
          onPointerDown={(e) => e.preventDefault()}
          style={{ left: shift }}
          className={`absolute z-30 w-[min(17rem,calc(100vw-1rem))] rounded-2xl border bg-card p-3 shadow-[0_24px_48px_-20px_rgba(0,0,0,0.45)] ${
            up ? "bottom-full mb-2" : "top-full mt-2"
          }`}
        >
          <p className="mb-1.5 px-1 text-xs font-medium text-foreground/60">Time</p>
          <div className="grid grid-cols-6 gap-1">
            {HOURS.map((h) => (
              <button
                key={h}
                type="button"
                tabIndex={-1}
                aria-pressed={h === hour}
                onClick={() => pick(Math.min(24 * 60, h * 60 + minute), false)}
                className={`${cell} ${h === hour ? on : off}`}
              >
                {pad(h)}
              </button>
            ))}
          </div>
          <p className="mt-3 mb-1.5 px-1 text-xs font-medium text-foreground/60">Minutter</p>
          <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${minutes.length}, minmax(0, 1fr))` }}>
            {minutes.map((m) => (
              <button
                key={m}
                type="button"
                tabIndex={-1}
                aria-pressed={m === minute}
                onClick={() => {
                  pick(hour * 60 + m, true);
                  field.current?.blur();
                }}
                className={`${cell} ${m === minute ? on : off}`}
              >
                :{pad(m)}
              </button>
            ))}
          </div>
          <p className="mt-3 px-1 text-xs text-foreground/55">Eller skriv tiden, for eksempel 11:20 eller 1120.</p>
        </div>
      )}
    </div>
  );
}
