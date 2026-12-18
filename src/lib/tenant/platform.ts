/**
 * Who runs this installation, and where (src/closed/platform.ts). Tuli's own values are in that file; in the open copy
 * it is replaced by one that reads them from the environment, so nothing there points at Tuli (docs/installation.md).
 */
export interface Platform {
  /** As people say it: «Tuli» */
  name: string;
  /** The company that runs the platform for the businesses, for the privacy notice. Empty: a business that runs its own */
  operator: string;
  /** Each business is on <id>.<domain>, and the platform itself on app.<domain> */
  domain: string;
  /** Test addresses, <id>-<testHost>. Null: none */
  testHost: string | null;
  /** The sending address when PLATFORM_EMAIL_FROM_ADDRESS is not set */
  emailFrom: string;
  /** Where the businesses write for help */
  contactEmail: string;
  /** Where all e-mail goes on a developer's machine when EMAIL_SANDBOX_TO is not set (src/lib/email/resend.ts) */
  sandboxInbox: string;
}
