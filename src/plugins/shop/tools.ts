import "server-only";
import { and, asc, gte, inArray, isNotNull, lt } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { countOrdersToSend } from "@/lib/admin/dashboard";
import { addDays, osloToUtc } from "@/lib/booking/time";
import { dato, definePluginTools, kr, today, tool, when } from "../define-tools";
import { orderStatus } from "./api/orders";

// Nettbutikken for AI-assistenter (docs/mcp.md): ordrene en dag, uten adresser, e-post og telefon.

const ordrerForDag = tool({
  name: "ordrer_for_dag",
  title: "Ordrene en dag",
  description: "Ordrer betalt en dag (standard i dag), med varer, sum og status, og hvor mange ordrer som venter på å bli sendt. Uten adresser, e-post og telefon.",
  scope: "salg:les",
  input: { dato: dato.optional().describe("ÅÅÅÅ-MM-DD (standard: i dag)") },
  changes: false,
  async run(args, caller) {
    const date = args.dato ?? today();
    const db = getDb();
    const o = schema.orders;
    const orders = await db
      .select({ id: o.id, status: o.status, paidAt: o.paidAt, shippingMethod: o.shippingMethod, name: o.name, totalOre: o.totalOre })
      .from(o)
      .where(and(isNotNull(o.paidAt), gte(o.paidAt, osloToUtc(date, 0)), lt(o.paidAt, osloToUtc(addDays(date, 1), 0))))
      .orderBy(asc(o.paidAt));
    const items = orders.length
      ? await db
          .select({ orderId: schema.orderItems.orderId, name: schema.orderItems.name, variant: schema.orderItems.variantName, quantity: schema.orderItems.quantity })
          .from(schema.orderItems)
          .where(inArray(schema.orderItems.orderId, orders.map((x) => x.id)))
      : [];
    return {
      ok: true,
      data: {
        dato: date,
        venter_paa_sending: await countOrdersToSend(),
        ordrer: orders.map((x) => ({
          ordre_id: x.id,
          betalt: when(x.paidAt!).klokkeslett,
          status: orderStatus(x).label,
          sum_kr: kr(x.totalOre),
          levering: x.shippingMethod,
          ...(caller.health ? {} : { kunde: x.name }),
          varer: items.filter((i) => i.orderId === x.id).map((i) => ({ navn: i.variant ? `${i.name} (${i.variant})` : i.name, antall: i.quantity })),
        })),
      },
    };
  },
});

export default definePluginTools({ id: "shop", tools: [ordrerForDag] });
