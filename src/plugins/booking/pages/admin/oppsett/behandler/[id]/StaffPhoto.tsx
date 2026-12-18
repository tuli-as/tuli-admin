"use client";

import { useState } from "react";
import ImageManager from "@/components/admin/ImageManager";

// The photo of a member of staff (Ryan 2026-11-30: «Når man trykker på en behandler burde man få opp ett lite bilde
// av behandleren og litt info»). The product uploader with room for one picture; the form gets it in «image».

export default function StaffPhoto({ initial, name }: { initial: string; name: string }) {
  const [images, setImages] = useState(initial ? [initial] : []);
  const slug = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return (
    <div>
      <ImageManager images={images} onChange={setImages} namePrefix={slug || "behandler"} max={1} folder="behandlere" />
      <input type="hidden" name="image" value={images[0] ?? ""} />
    </div>
  );
}
