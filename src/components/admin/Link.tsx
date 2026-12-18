"use client";

import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { useRef, type ComponentProps } from "react";
import { prefetchPage } from "./prefetch";

// next/link for the admin. Next fetches every link that shows on the screen in advance; the admin pages
// are made per request, so that gave nothing but load (34 extra requests each time Oversikt opened). Here
// a page is fetched ahead, whole, when the pointer rests on its link, the link gets focus or a finger
// touches it (prefetch.ts), so the click shows it at once (2026-11-21).

export default function Link({ prefetch = false, href, onMouseEnter, onMouseLeave, onFocus, onTouchStart, ...props }: ComponentProps<typeof NextLink>) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const warm = () => {
    if (typeof href === "string" && props.target !== "_blank") prefetchPage(router, href);
  };
  return (
    <NextLink
      href={href}
      prefetch={prefetch}
      onMouseEnter={(event) => {
        onMouseEnter?.(event);
        // Only when the pointer rests on the link, not for every link it passes over
        clearTimeout(timer.current);
        timer.current = setTimeout(warm, 60);
      }}
      onMouseLeave={(event) => {
        onMouseLeave?.(event);
        clearTimeout(timer.current);
      }}
      onFocus={(event) => {
        onFocus?.(event);
        warm();
      }}
      onTouchStart={(event) => {
        onTouchStart?.(event);
        warm();
      }}
      {...props}
    />
  );
}
