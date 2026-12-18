import { expireInactiveBonus } from "./api/bonus";
import { definePluginJobs } from "../define-jobs";

export default definePluginJobs({
  id: "club",
  // Expires unused bonus in the customer club, once a day
  daily: async (tenant) => {
    const expired = await expireInactiveBonus().catch((error) => console.error("[bonus] expiry failed", { tenant: tenant.id, error: String(error) }));
    if (expired) console.info("[bonus] expired balances", { tenant: tenant.id, count: expired });
    return expired ?? 0;
  },
});
