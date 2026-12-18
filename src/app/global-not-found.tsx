import type { Metadata } from "next";
import "./globals.css";
import { fontVariables } from "./fonts";

// For addresses that match no page at all (each business's own 404 page,
// src/app/sites/<id>/not-found.tsx, covers the rest). There is no shared root layout, so this
// page has its own <html>, and it knows nothing about the business.
export const metadata: Metadata = {
  title: "Siden finnes ikke",
  robots: { index: false, follow: false },
};

export default function GlobalNotFound() {
  return (
    <html lang="nb">
      <body className={`${fontVariables} font-sans antialiased min-h-screen flex flex-col`}>
        <main className="flex-1 container mx-auto px-4 py-24 text-center">
          <h1 className="text-6xl font-bold mb-4">404</h1>
          <p className="text-lg mb-8">Siden finnes ikke.</p>
          <a href="/" className="underline underline-offset-4">
            Til forsiden
          </a>
        </main>
      </body>
    </html>
  );
}
