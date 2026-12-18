import "server-only";

// Tilgangen «kunder»: kunden som er logget inn på nettsiden (navn og e-post), aldri en liste over kundene
export { getCustomer, requireCustomer, type CustomerUser } from "@/lib/auth/customer";
