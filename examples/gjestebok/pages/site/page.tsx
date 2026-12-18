import { ActionForm, inputClass } from "@tuli/plugin-sdk/ui";
import { godkjente } from "../../lib/data";
import { skrivAction } from "./actions";

export const metadata = { title: "Gjestebok", description: "Les hilsener fra andre, og skriv din egen." };

export default async function Gjestebok() {
  const hilsener = await godkjente(50);
  return (
    <div className="container mx-auto max-w-2xl px-4 py-14 md:py-20">
      <h1 className="font-serif text-4xl font-normal tracking-tight md:text-5xl">Gjestebok</h1>
      {hilsener.length > 0 && (
        <ul className="mt-8 space-y-4">
          {hilsener.map((h) => (
            <li key={h.id} className="kort rounded-3xl border p-6">
              <p className="break-words leading-relaxed">{h.tekst}</p>
              <p className="mt-2 text-sm text-foreground/70">{h.navn}</p>
            </li>
          ))}
        </ul>
      )}
      <h2 className="mt-10 font-serif text-2xl">Skriv en hilsen</h2>
      <p className="mb-4 mt-1 text-sm text-foreground/70">Navnet og hilsenen vises her når den er godkjent.</p>
      <ActionForm action={skrivAction} submit="Send hilsen">
        <label className="block space-y-1.5 text-sm font-medium">
          <span>Navn</span>
          <input name="navn" required maxLength={80} autoComplete="name" className={inputClass} />
        </label>
        <label className="block space-y-1.5 text-sm font-medium">
          <span>Hilsen</span>
          <textarea name="tekst" required maxLength={500} rows={4} className={`${inputClass} h-auto py-2`} />
        </label>
      </ActionForm>
    </div>
  );
}
