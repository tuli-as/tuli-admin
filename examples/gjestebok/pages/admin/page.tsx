import { BookHeart } from "lucide-react";
import { requireAdminPage } from "@tuli/plugin-sdk/server";
import { Button, EmptyState, PageHeader, StatusBadge } from "@tuli/plugin-sdk/ui";
import { alle } from "../../lib/data";
import { godkjennAction, slettAction } from "./actions";

export const metadata = { title: "Gjestebok" };

const dato = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Oslo" });

export default async function GjestebokAdmin() {
  await requireAdminPage();
  const hilsener = await alle();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Gjestebok" summary="Hilsenene vises på nettsiden når dere har godkjent dem." />
      {hilsener.length === 0 ? (
        <EmptyState icon={BookHeart}>Ingen hilsener ennå.</EmptyState>
      ) : (
        <ul className="space-y-2">
          {hilsener.map((h) => (
            <li key={h.id} className="glass-kort flex flex-wrap items-center justify-between gap-3 rounded-[22px] px-4 py-3.5">
              <div className="min-w-0 flex-1">
                <p className="break-words">{h.tekst}</p>
                <p className="text-sm text-muted-foreground">
                  {h.navn} · {dato.format(h.createdAt)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {h.godkjent ? (
                  <StatusBadge tone="ok">Vises</StatusBadge>
                ) : (
                  <form action={godkjennAction}>
                    <input type="hidden" name="id" value={h.id} />
                    <Button type="submit" className="rounded-full" aria-label={`Godkjenn hilsenen fra ${h.navn}`}>
                      Godkjenn
                    </Button>
                  </form>
                )}
                <form action={slettAction}>
                  <input type="hidden" name="id" value={h.id} />
                  <Button type="submit" variant="outline" className="rounded-full" aria-label={`Slett hilsenen fra ${h.navn}`}>
                    Slett
                  </Button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
