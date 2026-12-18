// Error codes Better Auth (Neon Auth at the businesses, Tuli-konto on app.tuli.no) adds as ?error=…
// when "Fortsett med Google" fails.

const MESSAGES: Record<string, string> = {
  account_not_linked:
    "Du har allerede en konto med denne e-posten. Logg inn med e-post og passord, og bekreft e-posten under Min konto. Da kobles Google til automatisk neste gang.",
  unable_to_link_account:
    "Du har allerede en konto med denne e-posten. Logg inn med e-post og passord, og bekreft e-posten under Min konto. Da kobles Google til automatisk neste gang.",
  "email_doesn't_match": "Google-kontoen har en annen e-postadresse enn kontoen din hos oss.",
  access_denied: "Innloggingen ble avbrutt hos Google.",
  state_mismatch: "Innloggingen ble startet i en annen fane eller tok for lang tid. Prøv igjen.",
  please_restart_the_process: "Innloggingen ble startet i en annen fane eller tok for lang tid. Prøv igjen.",
  signup_disabled: "Nye kontoer med Google er ikke slått på ennå.",
  email_not_found: "Google ga oss ikke e-postadressen din. Prøv en annen konto eller bruk e-post og passord.",
  tuli_konto_expired: "Innloggingen tok for lang tid. Prøv igjen.",
  tuli_konto_used: "Innloggingen er allerede brukt. Prøv igjen.",
  tuli_konto_state: "Innloggingen ble startet i en annen nettleser eller tok for lang tid. Prøv igjen.",
};

export function oauthErrorMessage(code: string | undefined): string {
  const fallback = "Innloggingen med Google ble ikke fullført. Prøv igjen, eller bruk e-post og passord.";
  if (!code) return fallback;
  return MESSAGES[code] ?? `${fallback} (feilkode: ${code.slice(0, 60)})`;
}
