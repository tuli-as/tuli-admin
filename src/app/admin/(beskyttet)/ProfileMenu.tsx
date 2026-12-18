"use client";

import Link from "@/components/admin/Link";
import { tellApp } from "@/components/app/bridge";
import { useTransition } from "react";
import { ArrowLeftRight, BellRing, ChevronDown, CircleUser, ExternalLink, LogOut } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

// The logged-in admin at the top right (Ryan 2026-11-21): initials, and on wide screens the name; a
// click opens Min konto, the public site and log out. Glass on the green header (wide screens) and on
// the dark bar phones have at the top, where only the initials show.

function initials(name: string, email: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0]?.[0] ?? email[0] ?? "?");
  return letters.toUpperCase();
}

export default function ProfileMenu({
  name,
  email,
  signOut,
  tone = "light",
  compact = false,
  inApp = false,
}: {
  /** In the Tuli app: its notifications and lock are under Min konto (AppSettings) */
  inApp?: boolean;
  name: string;
  email: string;
  signOut: () => Promise<void>;
  tone?: "light" | "dark";
  /** Only the initials (the dark bar on phones) */
  compact?: boolean;
}) {
  const dark = tone === "dark";
  const [signingOut, startSignOut] = useTransition();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Profil: ${name}`}
        className={cn(
          "flex items-center gap-2 rounded-full p-1 text-sm font-medium outline-none transition-colors focus-visible:ring-2",
          dark ? "admin-glass text-white hover:bg-white/15 focus-visible:ring-white" : "hover:bg-secondary focus-visible:ring-ring",
          !compact && "pr-3"
        )}
      >
        <span
          className={cn(
            "grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-semibold",
            dark ? "bg-white/15 text-white" : "bg-accent text-accent-foreground"
          )}
          aria-hidden
        >
          {initials(name, email)}
        </span>
        {!compact && (
          <>
            <span className="max-w-40 truncate">{name}</span>
            <ChevronDown className={cn("h-4 w-4", dark ? "text-white/70" : "text-muted-foreground")} aria-hidden />
          </>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="w-64 rounded-xl p-1.5">
        <DropdownMenuLabel className="px-2.5 py-2 font-normal">
          <span className="block truncate font-semibold">{name}</span>
          <span className="block truncate text-xs text-muted-foreground">{email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild className="rounded-lg px-2.5 py-2">
          <Link href="/admin/konto">
            <CircleUser className="h-4 w-4" aria-hidden /> Min konto
          </Link>
        </DropdownMenuItem>
        {inApp && (
          <DropdownMenuItem asChild className="rounded-lg px-2.5 py-2">
            <Link href="/admin/app">
              <BellRing className="h-4 w-4" aria-hidden /> Varsler og app
            </Link>
          </DropdownMenuItem>
        )}
        {inApp && (
          <DropdownMenuItem className="rounded-lg px-2.5 py-2" onSelect={() => tellApp({ tuli: "bedrifter" })}>
            <ArrowLeftRight className="h-4 w-4" aria-hidden /> Bytt bedrift
          </DropdownMenuItem>
        )}
        <DropdownMenuItem asChild className="rounded-lg px-2.5 py-2">
          <Link href="/" target="_blank">
            <ExternalLink className="h-4 w-4" aria-hidden /> Se nettsiden
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {/* Called directly: a form inside the menu could be removed as the menu closes, before it is sent */}
        <DropdownMenuItem variant="destructive" className="rounded-lg px-2.5 py-2" disabled={signingOut} onSelect={() => {
            // The Tuli app takes the business off its list (it is not «logged out by the server»)
            if (inApp) tellApp({ tuli: "utlogget" });
            startSignOut(() => signOut());
          }}>
          <LogOut className="h-4 w-4" aria-hidden /> {signingOut ? "Logger ut …" : "Logg ut"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
