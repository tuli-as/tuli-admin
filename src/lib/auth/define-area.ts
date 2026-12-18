/** An area of the admin that belongs to one function alone, put among the platform's own (src/lib/auth/roles.ts) */
export interface ClosedArea {
  id: string;
  label: string;
  text: string;
  paths: readonly string[];
  /** The platform's area it comes right after */
  after: string;
  /** Shown under Tilganger only where the business has this function or can ask for it */
  plugin: string;
  /** Part of the daily work, so the role Ansatt has it */
  staff?: true;
}
