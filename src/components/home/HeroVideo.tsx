"use client";

import { useEffect, useRef } from "react";

const videoType = (src: string) => (/\.webm$/i.test(src) ? "video/webm" : /\.mov$/i.test(src) ? "video/quicktime" : "video/mp4");

/**
 * Silent looping background video for the home page hero (web and mobile versions).
 * React does not render the `muted` attribute on the server, which blocks autoplay on
 * iOS, so it is set and playback started here, after the page has loaded. Skipped for prefers-reduced-motion;
 * the poster image behind it stays visible then (and while the video loads).
 */
export default function HeroVideo({ src, mobileSrc }: { src: string; /** Upright, for phones; missing = the same */ mobileSrc?: string }) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      video.pause();
      return;
    }
    video.muted = true;
    const play = () => {
      if (document.visibilityState === "visible") {
        video.play().catch(() => {
          // Autoplay refused (e.g. low power mode) – the poster image stays visible
        });
      }
    };
    // Start downloading the video only once the page has loaded, so it does not compete
    // with the poster image, fonts and scripts (the poster shows meanwhile)
    const start = () => {
      video.preload = "auto";
      video.load();
      play();
    };
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    // Browsers hold back playback in hidden tabs; start when the page is shown
    document.addEventListener("visibilitychange", play);
    return () => {
      window.removeEventListener("load", start);
      document.removeEventListener("visibilitychange", play);
    };
  }, []);

  return (
    <video
      ref={ref}
      muted
      loop
      playsInline
      preload="none"
      aria-hidden
      tabIndex={-1}
      className="absolute inset-0 h-full w-full object-cover motion-reduce:hidden"
    >
      {mobileSrc ? (
        <>
          <source src={src} type={videoType(src)} media="(min-width: 768px)" />
          <source src={mobileSrc} type={videoType(mobileSrc)} />
        </>
      ) : (
        <source src={src} type={videoType(src)} />
      )}
    </video>
  );
}
