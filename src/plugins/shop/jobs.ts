import { and, eq, lt } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ensureVippsWebhook, syncVippsOrder } from "@/lib/payments/vipps-orders";
import { isVippsConfigured } from "@/lib/vipps";
import { definePluginJobs } from "../define-jobs";

export default definePluginJobs({
  id: "shop",
  jobs: [
    {
      // Daily safety net at 06:30 UTC, for each business with Vipps: pending Vipps orders whose webhook never
      // arrived are checked against Vipps, so a customer who paid but closed the app still gets their order.
      id: "vipps",
      schedule: "30 6 * * *",
      log: "[vipps] daily check",
      run: async (tenant) => {
        if (!(await isVippsConfigured())) return { skipped: "Vipps er ikke satt opp" };
        await ensureVippsWebhook().catch((error) => console.error("[vipps] could not register webhook", { tenant: tenant.id, error: String(error) }));
        const pending = await getDb()
          .select()
          .from(schema.orders)
          .where(and(eq(schema.orders.paymentProvider, "vipps"), eq(schema.orders.status, "pending"), lt(schema.orders.createdAt, new Date(Date.now() - 10 * 60 * 1000))));
        const counts: Record<string, number> = {};
        for (const order of pending) {
          const result = await syncVippsOrder(order).catch(() => "error");
          counts[result] = (counts[result] ?? 0) + 1;
        }
        return { checked: pending.length, results: counts };
      },
    },
  ],
});
