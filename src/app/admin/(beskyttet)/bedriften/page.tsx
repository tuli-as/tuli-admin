import { Building2 } from "lucide-react";
import { PageHeader } from "@/components/admin/page-kit";
import { requireAdminPage } from "@/lib/auth/admin";
import { getTenant } from "@/lib/tenant/context";
import { loadTenantById } from "@/lib/tenant/registry";
import ActionForm from "@/components/admin/ActionForm";
import { inputClass } from "@/components/admin/form-styles";
import { saveOrgNumberAction } from "./actions";
import BusinessForm from "./BusinessForm";

export const metadata = { title: "Bedriften min" };
export const dynamic = "force-dynamic";

const orgNo = (n: string) => n.replace(/(\d{3})(?=\d)/g, "$1 ");

/**
 * Innstillinger → Bedriften min (Ryan 2026-11-29): the business's own details in one place: the name,
 * the organisation number, the contact details and opening hours, the logo and the browser tab icon.
 * Filled in once and used wherever they belong (the website, e-mails, receipts), so the website builder
 * shows them but does not edit them. A business set up by Tuli sees them, and asks Tuli to change them.
 */
export default async function BusinessPage() {
  await requireAdminPage();
  const cached = await getTenant();
  // Straight from the register, so what was just saved is what the form opens with
  const tenant = (await loadTenantById(cached.id).catch(() => null)) ?? cached;
  const s = tenant.settings;
  const own = tenant.createdVia === "registrering";

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        back={{ href: "/admin/innstillinger", label: "Innstillinger" }}
        title="Bedriften min"
        summary="Fyll inn én gang. Nettsiden, e-postene og kvitteringene henter det herfra."
      />

      {!own && (
        <p className="mb-4 rounded-2xl border border-warn-line bg-warn-soft px-4 py-3 text-sm text-warn">
          {tenant.name} er satt opp av Tuli. Ta kontakt med Tuli for å endre opplysningene.
        </p>
      )}

      <div className="space-y-4">
        {/* The organisation number, and the legal name that follows it from Enhetsregisteret */}
        <section id="org" aria-labelledby="org-tittel" className="glass-kort scroll-mt-6 rounded-[22px] p-5 md:p-6">
          <div className="flex items-start gap-4">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground" aria-hidden>
              <Building2 className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 id="org-tittel" className="text-lg">
                Organisasjonsnummer
              </h2>
              {tenant.orgNumber ? (
                <>
                  <p className="mt-1 font-medium">
                    {s.companyName || tenant.name} <span className="text-muted-foreground">· org.nr. {orgNo(tenant.orgNumber)}</span>
                  </p>
                  <p className="mt-0.5 text-sm text-muted-foreground">Fra Enhetsregisteret. Står på nettsiden, i salgsbetingelsene og på kvitteringene. Ta kontakt med Tuli for å endre det.</p>
                </>
              ) : own ? (
                <>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    Legg det inn når bedriften er registrert i Enhetsregisteret, og før dere tar betalt. Det juridiske navnet hentes derfra.
                  </p>
                  <ActionForm action={saveOrgNumberAction} submit="Lagre nummeret" className="mt-3 flex flex-wrap items-end gap-3" footerClassName="flex flex-wrap items-center gap-3">
                    <label className="block w-full max-w-xs">
                      <span className="sr-only">Organisasjonsnummer</span>
                      <input name="orgNumber" inputMode="numeric" autoComplete="off" maxLength={11} placeholder="123 456 789" required className={inputClass} />
                    </label>
                  </ActionForm>
                </>
              ) : (
                <p className="mt-0.5 text-sm text-muted-foreground">Ikke lagt inn.</p>
              )}
            </div>
          </div>
        </section>

        <BusinessForm
          readOnly={!own}
          initial={{
            name: tenant.name,
            phone: s.phone ?? "",
            email: s.email ?? "",
            address: s.address ?? "",
            openingHours: (s.openingHours ?? []).map((h) => `${h.days}: ${h.hours}`).join("\n"),
            logo: s.brand?.logo ?? "",
            icon: s.brand?.icon ?? "",
          }}
        />
      </div>
    </div>
  );
}
