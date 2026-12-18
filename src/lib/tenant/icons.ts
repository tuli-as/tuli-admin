import type { Metadata } from "next";
import type { TenantSettings } from "./types";

/** The business's own browser tab and home screen icons, for a root layout's metadata */
export function iconsFor(settings: TenantSettings): Pick<Metadata, "icons"> {
  const icon = settings.brand?.icon;
  if (!icon) return {};
  return { icons: { icon, apple: settings.brand?.appleIcon ?? icon } };
}
