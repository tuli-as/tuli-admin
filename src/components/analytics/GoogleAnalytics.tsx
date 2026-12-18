"use client";

import { useEffect, useState } from "react";
import Script from "next/script";
import { onConsentChange, readConsent } from "@/lib/analytics";

/** Loads Google Analytics once the visitor has accepted statistics cookies */
export default function GoogleAnalytics({ gaId }: { gaId: string }) {
  const [granted, setGranted] = useState(false);

  useEffect(() => {
    if (!gaId) return;
    // Reading the stored choice has to wait for the browser; it is not part of rendering
    const sync = () => setGranted(readConsent() === "granted");
    sync();
    return onConsentChange((consent) => {
      setGranted(consent === "granted");
      // Withdrawn: stop at once and clear Analytics' cookies
      if (consent !== "granted") {
        (window as unknown as Record<string, boolean>)[`ga-disable-${gaId}`] = true;
        for (const c of document.cookie.split(";")) {
          const name = c.split("=")[0].trim();
          if (name.startsWith("_ga")) {
            document.cookie = `${name}=; Max-Age=0; path=/; domain=.${location.hostname.replace(/^www\./, "")}`;
            document.cookie = `${name}=; Max-Age=0; path=/`;
          }
        }
      }
    });
  }, [gaId]);

  if (!gaId || !granted) return null;
  return (
    <>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`} strategy="afterInteractive" />
      <Script id="ga-init" strategy="afterInteractive">
        {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
window.gtag = gtag;
window['ga-disable-${gaId}'] = false;
gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'granted' });
gtag('js', new Date());
gtag('config', '${gaId}');`}
      </Script>
    </>
  );
}
