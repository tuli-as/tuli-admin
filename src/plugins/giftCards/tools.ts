import "server-only";
import { z } from "zod";
import { osloParts } from "@/lib/booking/time";
import { definePluginTools, fail, kr, tool } from "../define-tools";
import { getGiftCardByCode, unusableReason } from "./api";

// Gavekortene for AI-assistenter (docs/mcp.md): saldoen på ett kort, ut fra koden.

const gavekortSaldo = tool({
  name: "gavekort_saldo",
  title: "Saldo på et gavekort",
  description: "Saldoen på et gavekort, om det kan brukes, og når det går ut. Koden skrives som den står på kortet.",
  scope: "salg:les",
  input: { kode: z.string().trim().min(4).max(40) },
  changes: false,
  async run(args) {
    const card = await getGiftCardByCode(args.kode);
    const reason = unusableReason(card);
    // Unknown and pending look the same (unusableReason), so a code cannot be guessed from the answer
    if (!card || card.status === "pending") return fail(reason ?? "Fant ikke gavekortet.");
    return {
      ok: true,
      ider: { gavekortId: card.id },
      data: { saldo_kr: kr(card.balanceOre), kan_brukes: reason === null, ...(reason ? { hvorfor_ikke: reason } : {}), gaar_ut: card.expiresAt ? osloParts(card.expiresAt).date : null },
    };
  },
});

export default definePluginTools({ id: "giftCards", tools: [gavekortSaldo] });
