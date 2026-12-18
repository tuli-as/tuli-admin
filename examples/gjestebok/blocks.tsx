import { definePluginBlocks } from "@tuli/plugin-sdk/blocks";
import { godkjente } from "./lib/data";

// Innholdet i seksjonen på forsiden. Malen lager rammen og overskriften, som eieren kan skrive om.

async function nyeste() {
  const hilsener = await godkjente(3);
  if (!hilsener.length) return null;
  return (
    <ul className="grid gap-6 md:grid-cols-3">
      {hilsener.map((h) => (
        <li key={h.id} className="kort rounded-3xl border p-6">
          <p className="leading-relaxed">{h.tekst}</p>
          <p className="mt-3 text-sm text-foreground/70">{h.navn}</p>
        </li>
      ))}
    </ul>
  );
}

export default definePluginBlocks({
  id: "gjestebok",
  views: {
    gjestebok: { title: "Hilsener fra gjestene", empty: "Godkjenn den første hilsenen under Gjestebok, så vises den her.", render: nyeste },
  },
});
