"use client";

import { useActionState, useState } from "react";
import { BadgePercent, Gift, Loader2, Package, ShoppingBag, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CampaignKind } from "@/db/schema";
import { cn } from "@/lib/utils";
import ImageManager from "@/components/admin/ImageManager";
import { saveCampaign } from "./actions";
import type { Words } from "@/lib/tenant/words";

const inputClass =
  "h-11 w-full rounded-xl border bg-background px-4 text-[15px] focus:outline-none focus:ring-2 focus:ring-ring";

export interface CampaignFormValues {
  id?: number;
  kind: CampaignKind;
  title: string;
  description: string;
  treatmentSlug: string;
  productSlug: string;
  image: string;
  price: string;
  compareAtPrice: string;
  bonus: string;
  bonusStep: string;
  badge: string;
  startsOn: string;
  endsOn: string;
  published: boolean;
  showOnHome: boolean;
  /** Kind "sale": the discount, in percent or kroner, and what it covers (src/plugins/campaigns/shared/sale-rules.ts) */
  saleUnit: "prosent" | "kroner";
  saleValue: string;
  saleScope: string;
  saleTarget: string;
}

interface Props {
  initial: CampaignFormValues;
  treatments: { group: string; options: { slug: string; name: string }[] }[];
  products: { id: string; slug: string; name: string; onSale: boolean }[];
  /** The shop's categories and brands, for a sale on one of them */
  categories?: { slug: string; name: string }[];
  brands?: { slug: string; name: string }[];
  /** The kinds the business can use (a shop without treatments gets no treatment campaigns) */
  kinds?: CampaignKind[];
  /** The industry's words (src/lib/tenant/words.ts) */
  words?: Pick<Words, "Service" | "service" | "theService" | "atPlace">;
}

const KINDS: {
  value: CampaignKind;
  label: string;
  text: string;
  icon: typeof Sparkles;
}[] = [
  {
    value: "sale",
    label: "Rabatt på varer",
    text: "Satt ned pris i nettbutikken i en periode",
    icon: BadgePercent,
  },
  {
    value: "treatment",
    label: "Behandling",
    text: "Tilbud på en behandling i klinikken",
    icon: Sparkles,
  },
  {
    value: "product",
    label: "Produkt",
    text: "Løft fram ett produkt fra nettbutikken",
    icon: Package,
  },
  {
    value: "shop",
    label: "Alle tilbud",
    text: "Hvert produkt med førpris som eget kort",
    icon: ShoppingBag,
  },
  {
    value: "giftcard",
    label: "Gavekort",
    text: "Bonus når kunden kjøper gavekort på nett",
    icon: Gift,
  },
];

function Field({
  label,
  hint,
  htmlFor,
  children,
}: {
  label: string;
  hint?: string;
  htmlFor: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="text-sm font-medium">
        {label}
      </label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export default function CampaignForm({ initial, treatments, products, categories = [], brands = [], kinds, words: w = { Service: "Behandling", service: "behandling", theService: "behandlingen", atPlace: "i klinikken" } }: Props) {
  const [state, action, pending] = useActionState(saveCampaign, {});
  const [kind, setKind] = useState<CampaignKind>(initial.kind);
  const [images, setImages] = useState(initial.image ? [initial.image] : []);
  const [saleScope, setSaleScope] = useState(initial.saleScope || "alle");
  const [saleUnit, setSaleUnit] = useState(initial.saleUnit);
  const chosen = new Set(initial.saleScope === "varer" ? initial.saleTarget.split(",") : []);

  return (
    <form
      action={action}
      className="glass-kort rounded-[22px] space-y-5 p-5 md:p-6"
    >
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="image" value={images[0] ?? ""} />

      <fieldset>
        <legend className="mb-2 text-sm font-medium">Type kampanje</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {KINDS.filter((k) => !kinds || kinds.includes(k.value) || k.value === initial.kind).map((k) => (k.value === "treatment" ? { ...k, label: w.Service, text: `Tilbud på en ${w.service} ${w.atPlace}` } : k)).map(({ value, label, text, icon: Icon }) => (
            <button
              key={value}
              type="button"
              onClick={() => setKind(value)}
              aria-pressed={kind === value}
              className={cn(
                "rounded-xl border p-3 text-left transition-colors",
                kind === value
                  ? "border-primary bg-primary/5 ring-1 ring-primary"
                  : "bg-background hover:bg-secondary",
              )}
            >
              <span className="flex items-center gap-2 text-sm font-medium">
                <Icon className="h-4 w-4 text-primary" aria-hidden /> {label}
              </span>
              <span className="mt-1 block text-xs text-foreground/65">
                {text}
              </span>
            </button>
          ))}
        </div>
      </fieldset>

      {kind === "product" && (
        <Field
          label="Produkt"
          htmlFor="productSlug"
          hint="Pris og førpris hentes fra produktet. Sett førpris på produktet for å vise rabatt."
        >
          <select
            id="productSlug"
            name="productSlug"
            required
            defaultValue={initial.productSlug}
            className={inputClass}
          >
            <option value="">Velg produkt …</option>
            {products.map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.name}
                {p.onSale ? " (på tilbud)" : ""}
              </option>
            ))}
          </select>
        </Field>
      )}

      {kind === "sale" && (
        <div className="space-y-4 rounded-2xl bg-secondary/40 p-4">
          <div className="grid gap-4 sm:grid-cols-[auto_1fr]">
            <fieldset>
              <legend className="mb-1.5 text-sm font-medium">Rabatt</legend>
              <div className="flex rounded-full border bg-background p-1">
                {(["prosent", "kroner"] as const).map((u) => (
                  <button key={u} type="button" onClick={() => setSaleUnit(u)} aria-pressed={saleUnit === u} className={cn("rounded-full px-3.5 py-1.5 text-sm font-medium", saleUnit === u ? "bg-primary text-primary-foreground" : "text-foreground/70")}>
                    {u === "prosent" ? "Prosent" : "Kroner"}
                  </button>
                ))}
              </div>
              <input type="hidden" name="saleUnit" value={saleUnit} />
            </fieldset>
            <Field label={saleUnit === "prosent" ? "Prosent av" : "Kroner av"} htmlFor="saleValue" hint={saleUnit === "prosent" ? "F.eks. 20 for 20 % av. Prisen rundes til hele kroner." : "F.eks. 100 for 100 kr av hver vare."}>
              <input id="saleValue" name="saleValue" inputMode="decimal" required defaultValue={initial.saleValue} className={inputClass} />
            </Field>
          </div>

          <Field label="Gjelder" htmlFor="saleScope">
            <select id="saleScope" name="saleScope" value={saleScope} onChange={(e) => setSaleScope(e.target.value)} className={inputClass}>
              <option value="alle">Alle varene</option>
              {categories.length > 0 && <option value="kategori">En kategori</option>}
              {brands.length > 0 && <option value="merke">Et merke</option>}
              <option value="varer">Utvalgte varer</option>
            </select>
          </Field>
          {saleScope === "kategori" && (
            <Field label="Kategori" htmlFor="saleCategory">
              <select id="saleCategory" name="saleCategory" required defaultValue={initial.saleScope === "kategori" ? initial.saleTarget : ""} className={inputClass}>
                <option value="">Velg kategori …</option>
                {categories.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {saleScope === "merke" && (
            <Field label="Merke" htmlFor="saleBrand">
              <select id="saleBrand" name="saleBrand" required defaultValue={initial.saleScope === "merke" ? initial.saleTarget : ""} className={inputClass}>
                <option value="">Velg merke …</option>
                {brands.map((b) => (
                  <option key={b.slug} value={b.slug}>
                    {b.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {saleScope === "varer" && (
            <fieldset>
              <legend className="mb-1.5 text-sm font-medium">Varer</legend>
              {products.length === 0 ? (
                <p className="text-sm text-muted-foreground">Ingen varer ennå. Legg inn varer under Salg → Produkter først.</p>
              ) : (
                <ul className="max-h-60 space-y-1 overflow-y-auto rounded-xl border bg-background p-2">
                  {products.map((p) => (
                    <li key={p.id}>
                      <label className="flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-secondary/60">
                        <input type="checkbox" name="saleProducts" value={p.id} defaultChecked={chosen.has(p.id)} className="h-4 w-4 accent-primary" />
                        {p.name}
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </fieldset>
          )}
          <p className="text-sm text-foreground/75">
            Prisen settes ned i nettbutikken, i handlekurven og ved betaling mens kampanjen går, og den vanlige prisen vises som førpris. Når kampanjen er slutt, er prisene som før. Kassen i lokalet bruker de vanlige prisene.
          </p>
        </div>
      )}

      {kind === "giftcard" && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Bonus (kr)" htmlFor="bonus">
              <input
                id="bonus"
                name="bonus"
                inputMode="decimal"
                required
                defaultValue={initial.bonus}
                className={inputClass}
              />
            </Field>
            <Field label="For hver (kr)" htmlFor="bonusStep">
              <input
                id="bonusStep"
                name="bonusStep"
                inputMode="decimal"
                required
                defaultValue={initial.bonusStep}
                className={inputClass}
              />
            </Field>
          </div>
          <p className="rounded-xl bg-secondary/60 px-4 py-3 text-sm text-foreground/75">
            Med 100 kr for hver 1000 kr får den som kjøper et gavekort på 2500 kr,
            et eget bonusgavekort på 200 kr på e-post. Gjelder gavekort kjøpt på
            nett mens kampanjen er aktiv. Bonuskortene telles ikke som salg.
          </p>
        </>
      )}

      {kind !== "shop" && (
        <Field
          label={kind === "treatment" ? "Tittel" : "Tittel (valgfritt)"}
          htmlFor="title"
          hint={
            kind === "treatment"
              ? "F.eks. «Profhilo – 20 % i oktober»"
              : kind === "giftcard"
                ? "Tom = «Få 100 kr ekstra for hver 1 000 kr i gavekort»"
                : kind === "sale"
                  ? "Vises på forsiden, f.eks. «Black Week: 20 % på alt»"
                  : "Tom = produktnavnet"
          }
        >
          <input
            id="title"
            name="title"
            required={kind === "treatment"}
            maxLength={120}
            defaultValue={initial.title}
            className={inputClass}
          />
        </Field>
      )}

      {kind === "treatment" && (
        <Field
          label={w.Service}
          htmlFor="treatmentSlug"
          hint={`Kortet får fargen til kategorien og en lenke til ${w.theService}.`}
        >
          <select
            id="treatmentSlug"
            name="treatmentSlug"
            defaultValue={initial.treatmentSlug}
            className={inputClass}
          >
            <option value="">Ingen bestemt {w.service}</option>
            {treatments.map((g) => (
              <optgroup key={g.group} label={g.group}>
                {g.options.map((t) => (
                  <option key={t.slug} value={t.slug}>
                    {t.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </Field>
      )}

      {kind === "shop" && (
        <p className="rounded-xl bg-secondary/60 px-4 py-3 text-sm text-foreground/75">
          Hvert produkt som har førpris, vises som eget kort på forsiden med
          bilde, rabatt og pris. Kortet går rett til produktet.
        </p>
      )}

      {kind === "treatment" && (
        <Field label="Tekst (valgfritt)" htmlFor="description">
          <textarea
            id="description"
            name="description"
            rows={2}
            maxLength={600}
            defaultValue={initial.description}
            className="w-full rounded-xl border bg-background px-4 py-3 text-[15px] focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </Field>
      )}

      <div
        className={cn(
          "grid gap-4",
          kind === "treatment" ? "sm:grid-cols-3" : "sm:grid-cols-1",
        )}
      >
        {kind === "treatment" && (
          <>
            <Field label="Kampanjepris (kr)" htmlFor="price">
              <input
                id="price"
                name="price"
                inputMode="decimal"
                defaultValue={initial.price}
                className={inputClass}
              />
            </Field>
            <Field label="Ordinær pris (kr)" htmlFor="compareAtPrice">
              <input
                id="compareAtPrice"
                name="compareAtPrice"
                inputMode="decimal"
                defaultValue={initial.compareAtPrice}
                className={inputClass}
              />
            </Field>
          </>
        )}
        <Field
          label="Merke på kortet"
          htmlFor="badge"
          hint={
            kind === "treatment"
              ? "F.eks. «−20 %»"
              : kind === "giftcard"
                ? "Tom = bonusen i prosent, f.eks. «+10 %»"
                : "Tom = rabatten i prosent"
          }
        >
          <input
            id="badge"
            name="badge"
            maxLength={20}
            defaultValue={initial.badge}
            className={inputClass}
          />
        </Field>
      </div>

      {kind !== "shop" && (
        <div className="space-y-1.5">
          <p className="text-sm font-medium">Bilde (valgfritt)</p>
          <ImageManager
            images={images}
            onChange={setImages}
            namePrefix="kampanje"
            max={1}
          />
          <p className="text-xs text-muted-foreground">
            {kind === "product"
              ? "Tom = produktbildet."
              : kind === "giftcard"
                ? "Tom = bildet på gavekortsiden, eller et ikon."
                : `Tom = fargen og ikonet til ${w.theService}.`}
          </p>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Fra og med (valgfritt)"
          htmlFor="startsOn"
          hint="Tom = vises med en gang"
        >
          <input
            id="startsOn"
            name="startsOn"
            type="date"
            defaultValue={initial.startsOn}
            className={inputClass}
          />
        </Field>
        <Field
          label="Til og med (valgfritt)"
          htmlFor="endsOn"
          hint="Kampanjen forsvinner av seg selv etter denne dagen"
        >
          <input
            id="endsOn"
            name="endsOn"
            type="date"
            defaultValue={initial.endsOn}
            className={inputClass}
          />
        </Field>
      </div>

      <div className="space-y-2">
        <label className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            name="published"
            defaultChecked={initial.published}
            className="h-4 w-4 accent-primary"
          />
          Aktiv (vises på nettsiden)
        </label>
        <label className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            name="showOnHome"
            defaultChecked={initial.showOnHome}
            className="h-4 w-4 accent-primary"
          />
          Vis på forsiden
        </label>
      </div>

      {state.error && (
        <p
          role="alert"
          className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger"
        >
          {state.error}
        </p>
      )}

      <Button type="submit" disabled={pending} className="rounded-full px-6">
        {pending && <Loader2 className="h-4 w-4 animate-spin" />}
        Lagre kampanje
      </Button>
    </form>
  );
}
