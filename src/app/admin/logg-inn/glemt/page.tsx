import type { Metadata } from "next";
import ResetPasswordForm from "@/app/sites/[tenant]/(shop)/konto/glemt-passord/ResetPasswordForm";
import AuthShell from "../AuthShell";

// «Glemt passord?» for the admin, under the admin's own login: the shop's page shows «Kommer snart»
// until the website is published, so a new business could not reset its password there.

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Glemt passord – admin", robots: { index: false, follow: false } };

export default function AdminForgotPasswordPage() {
  return (
    <AuthShell title="Glemt passord" intro="Vi sender en kode til e-posten din. Med koden velger du et nytt passord.">
      <ResetPasswordForm loginPath="/admin/logg-inn" />
    </AuthShell>
  );
}
