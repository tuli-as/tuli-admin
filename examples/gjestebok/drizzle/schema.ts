import { boolean, index, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

// Pluginens egne tabeller. De lages bare hos bedrifter som slår den på. Etter en endring: PLUGIN=gjestebok npm run db:plugin

export const hilsener = pgTable(
  "gjestebok_hilsener",
  {
    id: serial("id").primaryKey(),
    navn: text("navn").notNull(),
    tekst: text("tekst").notNull(),
    godkjent: boolean("godkjent").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("gjestebok_hilsener_godkjent").on(t.godkjent, t.createdAt)]
);
