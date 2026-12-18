import SocialIcon from "@/components/layout/SocialIcon";
import type { SocialKey } from "@/lib/tenant/site-design";

// The small drawings of the layout «Luftig»

function InstagramIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4.2" />
      <circle cx="17.4" cy="6.6" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

function FacebookIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M13.5 21v-8h2.7l.4-3h-3.1V8.1c0-.9.25-1.5 1.5-1.5H16.7V3.9c-.3-.04-1.3-.13-2.5-.13-2.5 0-4.2 1.5-4.2 4.3V10H7.3v3H10v8h3.5Z" />
    </svg>
  );
}

export function ArrowRight({ size = 22, strokeWidth = 1.6 }: { size?: number; strokeWidth?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 12h15M13 6l6 6-6 6" />
    </svg>
  );
}

/** The social media with its own drawing here, the others as in the template's footer */
export function Social({ name }: { name: SocialKey }) {
  if (name === "instagram") return <InstagramIcon />;
  if (name === "facebook") return <FacebookIcon />;
  return <SocialIcon name={name} className="h-5 w-5" />;
}
