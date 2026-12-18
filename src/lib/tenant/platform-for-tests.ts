import type { Platform } from "./platform";

// The platform the tests of addresses and e-mail run with, the same at Tuli and in the open copy:
//   vi.mock("@/closed/platform", () => import("@/lib/tenant/platform-for-tests"));
export const PLATFORM: Platform = {
  name: "Tuli",
  operator: "Tuli Technologies AS",
  domain: "tuli.no",
  testHost: "plattform-test.vercel.app",
  emailFrom: "post@send.tuli.no",
  contactEmail: "hei@tuli.no",
  sandboxInbox: "test@tuli.no",
};
