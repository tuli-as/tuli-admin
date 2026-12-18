// Every table in a business's own database, which drizzle-kit reads (drizzle.config.ts) and src/db/index.ts
// uses. Each table is defined where its owner is (docs/plugins.md, fase 5): the core in ./core-schema.ts,
// and a plugin in src/plugins/<id>/schema.ts. The tables kept their names and their migrations in
// ./drizzle. The cash register's tables stay here, unchanged, until kassen moves last (docs/plugins.md).
// The journal has its own database and schema (src/db/journal-schema.ts).
export * from "./core-schema";
export * from "../plugins/shop/schema";
export * from "../plugins/giftCards/schema";
export * from "../plugins/club/schema";
export * from "../plugins/treatments/schema";
export * from "../plugins/campaigns/schema";
export * from "../plugins/blog/schema";
export * from "../plugins/newsletter/schema";
export * from "../plugins/discountCodes/schema";
export * from "../plugins/pages/schema";
export * from "../plugins/booking/schema";
export * from "../plugins/courses/schema";
