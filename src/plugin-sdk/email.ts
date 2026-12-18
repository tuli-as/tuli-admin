import "server-only";

// Tilgangen «epost»: én e-post fra bedriften, med bedriftens avsender. Før bedriften er live, går den bare til dem
// som har tilgang til admin. Aldri til mange om gangen (nyhetsbrev krever samtykke, og har sin egen funksjon).
export { sendEmail, type Email } from "@/lib/email/send";
