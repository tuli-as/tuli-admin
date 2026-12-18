"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ImageDown, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { migrateShopifyImages, type ShopifyImageStatus } from "./bilder-actions";

/** Dashboard panel: copy the remaining Shopify product images to our own storage. */
export default function ShopifyImageMigration({ status }: { status: ShopifyImageStatus }) {
  const router = useRouter();
  const [running, setRunning] = useState(false);
  const [moved, setMoved] = useState(0);
  const [failed, setFailed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (status.images === 0 && !running && !done) return null;

  const run = async () => {
    setRunning(true);
    setError(null);
    let cursor = 0;
    let totalMoved = 0;
    let totalFailed = 0;
    try {
      for (;;) {
        const result = await migrateShopifyImages(cursor);
        if (result.error) {
          setError(result.error);
          break;
        }
        totalMoved += result.migrated;
        totalFailed += result.failed;
        setMoved(totalMoved);
        setFailed(totalFailed);
        if (result.nextCursor === null) {
          setDone(true);
          break;
        }
        cursor = result.nextCursor;
      }
    } catch {
      setError("Noe gikk galt. Prøv igjen – bilder som allerede er flyttet, hoppes over.");
    }
    setRunning(false);
    router.refresh();
  };

  const percent = status.images ? Math.min(100, Math.round(((moved + failed) / status.images) * 100)) : 100;

  return (
    <section className="glass-kort rounded-[22px] mt-8 p-5" aria-labelledby="bilder-shopify">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex gap-3">
          {done && !failed ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
          ) : (
            <ImageDown className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
          )}
          <div>
            <h2 id="bilder-shopify" className="font-medium">
              {done
                ? failed
                  ? `${moved} bilder flyttet, ${failed} kunne ikke hentes`
                  : "Alle produktbildene er flyttet"
                : status.images === 1
                  ? "1 produktbilde ligger fortsatt hos Shopify"
                  : `${status.images} produktbilder ligger fortsatt hos Shopify`}
            </h2>
            <p className="text-sm text-foreground/70">
              {done
                ? failed
                  ? "Bildene som ikke kunne hentes, bruker fortsatt Shopify-adressen. Last dem opp på nytt i produktet."
                  : "Bildene ligger nå i deres egen lagring og forsvinner ikke når Shopify legges ned."
                : `Flytt ${status.images === 1 ? "det" : "dem"} til deres egen lagring før Shopify-butikken legges ned.`}
            </p>
          </div>
        </div>
        {!done && (
          <Button onClick={run} disabled={running} className="shrink-0 rounded-full">
            {running && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {running ? "Flytter …" : "Flytt bildene"}
          </Button>
        )}
      </div>
      {(running || moved > 0) && !done && (
        <div className="mt-4">
          <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
            <div className="h-full bg-primary transition-all" style={{ width: `${percent}%` }} />
          </div>
          <p className="mt-2 text-xs text-muted-foreground" aria-live="polite">
            {moved} av {status.images} bilder flyttet
          </p>
        </div>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
    </section>
  );
}
