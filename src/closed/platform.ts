import type { Platform } from "@/lib/tenant/platform";

// Din egen installasjon, fra miljøvariablene (docs/installasjon.md). Uten PLATFORM_DOMAIN er bedriftene på
// <id>.localhost, på denne maskinen
const domain = process.env.PLATFORM_DOMAIN?.trim().toLowerCase() || "localhost";
// example.com er satt av til eksempler, så e-post dit når aldri noen
const standard = `post@${domain === "localhost" ? "example.com" : domain}`;
const contactEmail = process.env.PLATFORM_CONTACT_EMAIL?.trim() || standard;

export const PLATFORM: Platform = {
  name: process.env.PLATFORM_NAME?.trim() || "Plattformen",
  operator: process.env.PLATFORM_OPERATOR?.trim() || "",
  domain,
  testHost: null,
  emailFrom: standard,
  contactEmail,
  sandboxInbox: contactEmail,
};
