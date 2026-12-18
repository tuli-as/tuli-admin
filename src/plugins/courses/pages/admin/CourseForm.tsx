"use client";

import { useState } from "react";
import ActionForm, { inputClass } from "@/components/admin/ActionForm";
import { saveCourse } from "./actions";

export interface CourseFormValues {
  id?: number;
  kind: "enkelt" | "rekke" | "fast";
  title: string;
  description: string;
  location: string;
  price: string;
  vatRate: number;
  capacity: string;
  cancelHours: string;
  published: boolean;
}

const KINDS = [
  { value: "enkelt", label: "Én gang", text: "En kurskveld eller et arrangement, ett tidspunkt." },
  { value: "rekke", label: "Kursrekke", text: "Flere ganger som hører sammen og kjøpes samlet." },
  { value: "fast", label: "Fast time hver uke", text: "Samme tid hver uke. Man melder seg på én gang om gangen." },
] as const;

/** The course itself: what it is, the price, the seats and the deadline to cancel (docs/kurs.md) */
export default function CourseForm({ initial, locked, titleExample }: { initial: CourseFormValues; locked: boolean; /** The trade's example name (words.ts) */ titleExample: string }) {
  // A free course has no money to give back (simulering 2026-11-29, V14)
  const [price, setPrice] = useState(initial.price);
  const free = price.trim() !== "" && Number(price.replace(/\s/g, "").replace(",", ".")) === 0;
  return (
    <ActionForm action={saveCourse} submit={initial.id ? "Lagre" : "Lag kurset"} className="glass-kort rounded-[22px] space-y-5 p-5">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Hva slags kurs</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {KINDS.map((k) => (
            <label key={k.value} className="flex cursor-pointer flex-col rounded-xl border p-3 text-sm has-[:checked]:border-primary has-[:checked]:bg-accent/40 has-[:disabled]:opacity-60">
              <span className="flex items-center gap-2 font-medium">
                <input type="radio" name="kind" value={k.value} defaultChecked={initial.kind === k.value} disabled={locked && initial.kind !== k.value} className="accent-[var(--primary)]" />
                {k.label}
              </span>
              <span className="mt-1 text-foreground/65">{k.text}</span>
            </label>
          ))}
        </div>
        {locked && <input type="hidden" name="kind" value={initial.kind} />}
        {locked && <p className="mt-1 text-xs text-foreground/60">Typen kan ikke endres når noen har meldt seg på.</p>}
      </fieldset>
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium">Navn</span>
        <input name="title" required maxLength={120} defaultValue={initial.title} placeholder={titleExample} className={inputClass} />
      </label>
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium">Om kurset</span>
        <textarea name="description" rows={5} maxLength={4000} defaultValue={initial.description} placeholder="Hva deltakerne gjør, hva som er med, og hva de bør ta med seg." className={`${inputClass} h-auto py-2`} />
      </label>
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium">Sted (valgfritt)</span>
        <input name="location" maxLength={200} defaultValue={initial.location} placeholder="Adressen, eller rommet kurset er i" className={inputClass} />
      </label>
      <div className="grid gap-4 sm:grid-cols-4">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Pris (kr)</span>
          <input name="price" inputMode="numeric" required value={price} onChange={(e) => setPrice(e.target.value)} className={inputClass} />
          <span className="mt-1 block text-xs text-foreground/60">0 = gratis. Hver uke: per gang.</span>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Mva</span>
          <select name="vatRate" defaultValue={String(initial.vatRate)} className={inputClass}>
            <option value="25">25 %</option>
            <option value="12">12 %</option>
            <option value="0">0 % (fritatt)</option>
          </select>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Plasser</span>
          <input name="capacity" inputMode="numeric" required defaultValue={initial.capacity} className={inputClass} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Avmelding (timer før)</span>
          <input name="cancelHours" inputMode="numeric" required defaultValue={initial.cancelHours} className={inputClass} />
        </label>
      </div>
      <p className="text-xs text-foreground/60">
        {free ? "Deltakerne kan melde seg av selv fram til fristen." : "Deltakerne kan melde seg av selv og få pengene tilbake fram til fristen."} Kurs og
        undervisning kan være fritatt for mva; spør regnskapsføreren hvis du er usikker.
      </p>
      {initial.id && (
        <label className="flex items-center gap-2.5 text-sm">
          <input type="checkbox" name="published" defaultChecked={initial.published} className="h-4 w-4 accent-[var(--primary)]" />
          Publisert: kundene ser kurset og kan melde seg på
        </label>
      )}
    </ActionForm>
  );
}
