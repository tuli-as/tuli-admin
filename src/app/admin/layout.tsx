import type { Metadata } from "next";
import { Toaster } from "@/components/ui/sonner";
import { ThemeProvider } from "@/components/layout/ThemeProvider";
import "../globals.css";
import { tuliFontVariables } from "../fonts";
import { getSite } from "@/lib/tenant/context";
import { iconsFor } from "@/lib/tenant/icons";

// Root layout for the admin, shared by every business (the public pages have one each in
// src/app/sites/<id>/layout.tsx). Never indexed. The admin has Tuli's own look for every business
// (`.tuli` in globals.css, Ryan 2026-11-18); the business shows with its name and logo in the menu.
export async function generateMetadata(): Promise<Metadata> {
  // The business's own icon in the browser tab (the proxy always sets the business for /admin)
  const settings = await getSite().catch(() => null);
  return { title: "Admin", robots: { index: false, follow: false }, ...(settings ? iconsFor(settings) : {}) };
}

export default async function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="nb" suppressHydrationWarning className={`tuli ${tuliFontVariables}`}>
      <body className="font-sans antialiased min-h-screen flex flex-col">
        <ThemeProvider attribute="class" defaultTheme="light" forcedTheme="light" disableTransitionOnChange>
          {children}
          {/* On phones above the bar at the bottom of the admin */}
          <Toaster position="bottom-right" mobileOffset={{ bottom: "5rem" }} />
        </ThemeProvider>
      </body>
    </html>
  );
}
