import Link from "@/components/admin/Link";
import { LogOut } from "lucide-react";
import { ownerEmails, requireAdminPage } from "@/lib/auth/admin";
import { getAuth } from "@/lib/auth/server";
import { getDb, hasDatabase, schema } from "@/db";
import { eq } from "drizzle-orm";
import { getTenant } from "@/lib/tenant/context";
import { deleteBlock } from "@/lib/tenant/delete-business";
import { RECORD_PLUGINS } from "@/plugins/registry";
import { signOut } from "../../logg-inn/actions";
import ActionForm from "@/components/admin/ActionForm";
import { inputClass } from "@/components/admin/form-styles";
import { saveNameAction } from "./actions";
import { DeleteBusinessForm, LeaveForm } from "./DangerForms";

// Admin → Min konto: opened from the e-mail address at the bottom of the menu

export const metadata = { title: "Min konto" };
export const dynamic = "force-dynamic";

const PROVIDERS: Record<string, string> = { google: "Google", credential: "E-post og passord" };

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default async function AccountPage() {
  const admin = await requireAdminPage();
  const [tenant, owners, block] = await Promise.all([getTenant(), ownerEmails(), deleteBlock(admin)]);
  const auth = await getAuth();
  const accounts = await auth
    .listAccounts()
    .then((r) => (Array.isArray(r.data) ? r.data.map((a: { providerId: string }) => a.providerId) : []))
    .catch(() => [] as string[]);
  const fromDrift = admin.id.startsWith("tuli:");
  const isOwner = !fromDrift && owners.includes(admin.email.toLowerCase());
  const added =
    !isOwner && !fromDrift && hasDatabase()
      ? (await getDb().select({ email: schema.adminUsers.email }).from(schema.adminUsers).where(eq(schema.adminUsers.email, admin.email.toLowerCase()))).length > 0
      : false;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-3xl md:text-4xl">Min konto</h1>
      {/* The Tuli app's notifications and lock are on their own page, /admin/app (Ryan 2026-12-01) */}

      <section className="glass-kort rounded-[22px] p-5">
        <h2 className="font-serif text-2xl">Kontoen din</h2>
        <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[10rem_1fr]">
          <dt className="text-foreground/60">E-post</dt>
          <dd className="break-all">{admin.email}</dd>
          <dt className="text-foreground/60">Logger inn med</dt>
          <dd>
            {fromDrift ? "Tuli drift, i 8 timer" : accounts.length ? [...new Set(accounts)].map((p) => PROVIDERS[p] ?? p).join(" og ") : "Ukjent"}
          </dd>
          <dt className="text-foreground/60">Rolle</dt>
          <dd>{fromDrift ? `Fra Tuli, hos ${tenant.name}` : isOwner ? `Eier av ${tenant.name}` : `Admin hos ${tenant.name}`}</dd>
        </dl>
        {/* From the platform's panel (src/lib/auth/drift-pass.ts) there is no login here to rename */}
        {!fromDrift && (
          <ActionForm action={saveNameAction} submit="Lagre navnet" className="mt-5 space-y-3">
            <label className="block max-w-sm">
              <span className="mb-1.5 block text-sm font-medium">Navn</span>
              <input name="name" defaultValue={admin.name === admin.email ? "" : admin.name} autoComplete="name" maxLength={100} required className={inputClass} />
            </label>
          </ActionForm>
        )}
        <form action={signOut} className="mt-5 border-t pt-4">
          <button type="submit" className="knapp knapp-rod bg-destructive text-white">
            <LogOut className="h-4 w-4" aria-hidden /> Logg ut
          </button>
        </form>
      </section>

      {isOwner && tenant.createdVia === "registrering" && (
        <section className="glass-kort rounded-[22px] border-danger-line p-5">
          <h2 className="font-serif text-2xl">Slett bedriften</h2>
          {block === "oppbevaring" ? (
            <p className="mt-2 text-sm text-foreground/75">
              {tenant.name} har {RECORD_PLUGINS.map((p) => p.label.toLowerCase()).join(" eller ")}. {capital(RECORD_PLUGINS.map((p) => p.records).join(" og "))} skal
              oppbevares i flere år etter loven, så Tuli hjelper dere med å avslutte. Ta kontakt med Tuli.
            </p>
          ) : (
            <>
              <p className="mt-2 text-sm text-foreground/75">
                Sletter {tenant.name} hos Tuli for godt: nettsiden og adressen, admin, alle kunder, ordrer, varer, timer og bilder, og innloggingene til alle som har
                tilgang. Det kan ikke angres.
              </p>
              <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-foreground/75">
                <li>
                  Har dere solgt noe, skal salget oppbevares i fem år etter bokføringsloven. Hent ut det dere trenger først
                  {tenant.modules.vatReport ? (
                    <>
                      , for eksempel under{" "}
                      <Link href="/admin/rapport" className="underline">
                        Rapport
                      </Link>
                    </>
                  ) : null}
                  .
                </li>
                <li>En Stripe-konto dere har koblet til, er deres egen og blir stående hos Stripe.</li>
              </ul>
              <DeleteBusinessForm slug={tenant.id} name={tenant.name} />
            </>
          )}
        </section>
      )}

      {!isOwner && added && (
        <section className="glass-kort rounded-[22px] p-5">
          <h2 className="font-serif text-2xl">Fjern tilgangen min</h2>
          <p className="mt-2 text-sm text-foreground/75">
            Du mister tilgangen til admin for {tenant.name}. Innloggingen din blir stående som kundekonto på nettsiden.
          </p>
          <LeaveForm name={tenant.name} />
        </section>
      )}
    </div>
  );
}
