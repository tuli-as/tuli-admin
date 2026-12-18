import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAdmin } from "@/lib/auth/admin";
import { getAuth } from "@/lib/auth/server";
import AuthShell from "../AuthShell";
import CodeLoginForm from "./CodeLoginForm";

// «Få en kode på e-post»: the way in for someone who has been given access (invited at sign-up or under
// Tilganger) and has no password, without making a customer account first. The code is only sent to
// addresses with access to the admin (src/lib/auth/otp-email.ts). Only where the platform runs the login.

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Logg inn med kode – admin", robots: { index: false, follow: false } };

export default async function AdminCodeLoginPage() {
  if (await getAdmin()) redirect("/admin");
  const kind = await getAuth()
    .then((a) => a.kind)
    .catch(() => null);
  return (
    <AuthShell title="Logg inn med kode" intro="For deg som har fått tilgang til admin. Vi sender en kode til e-posten din.">
      {kind === "tuli" ? <CodeLoginForm /> : <p className="text-sm text-foreground/75">Logg inn med Google, eller med e-post og passord. Har du glemt passordet, kan du lage et nytt.</p>}
    </AuthShell>
  );
}
