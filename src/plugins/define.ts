import type { Area, CoreArea } from "@/lib/auth/roles";
import type { DriftPushKind, PushChannel } from "@/lib/push/kinds";
import type { Industry } from "@/lib/tenant/industry";
import type { Access } from "./access";

// Hva en plugin sier om seg selv (docs/plugins.md): det kjernen leste fra lister skrevet inn for hånd. Fase 1:
// navnet, om bedriften slår den på selv, reglene, området i admin og adressene. Fase 2: kunder, betaling og søket;
// menypunktene (med ikoner) står i src/plugins/<id>/admin.ts. Ren kode uten server og uten React.

/** A page in the admin's search (src/lib/admin/search-index.ts) */
export interface PluginSearchItem {
  label: string;
  href: string;
  group: string;
  hint?: string;
  words?: string;
}

/** A kind of push notification in the Tuli app (src/lib/push/kinds.ts), for a function's own events */
export interface PluginPushKind {
  id: string;
  /** Its name in the app's settings */
  label: string;
  /** Who may get it: the same areas as in the admin */
  area: Area;
  /** The Android channel, so a person can silence the reports and keep the sales */
  channel: PushChannel;
  /** Its place in the list in the app, among all the kinds */
  order: number;
  /** Also sent to the drift panel, with the business's name */
  drift?: DriftPushKind;
}

/**
 * En tilgang en nøkkel for en AI-assistent kan få (MCP, docs/mcp.md), for verktøyene i src/plugins/<id>/tools.ts.
 * Nøkkelen får den bare når den som laget den, har området. Det finnes ingen tilgang for kassen, journalen,
 * innstillingene, tilgangene eller abonnementet.
 */
export interface PluginScope {
  /** Lagret på nøklene, så den endres aldri */
  id: `${string}:${string}`;
  area: Exclude<CoreArea, "innstillinger" | "tilganger" | "abonnement">;
  /** Hva nøkkelen kan, for den som lager den */
  label: string;
  /** Plassen i listen over tilganger */
  order: number;
  /** Tilbys ikke hos helsebedrifter */
  notInHealth?: true;
}

export interface PluginManifest {
  /** Nøkkelen i `tenants.modules`. Endres aldri: bedriftene har den lagret. */
  id: string;
  /** Navnet i driftspanelet, i `npm run tenant` og i varslene om ønsker */
  label: string;
  /** Hva den er, for den som leser koden */
  description: string;
  /**
   * Laget med @tuli/plugin-sdk (src/plugin-sdk, fase 6), og versjonen den trenger. Da bruker den bare SDK-en, aldri
   * kjernen eller andre plugins, og src/plugins/sdk.test.ts sjekker det. Uten: en av Tulis egne.
   */
  sdk?: number;
  /** Hvem som har laget den, med `sdk`: eieren ser det på Funksjoner */
  publisher?: string;
  /** Det den får tilgang til, med `sdk` (access.ts): nøyaktig det den bruker, og eieren ser det før den slås på */
  access?: readonly Access[];
  /**
   * Hva den lagrer om kundene og besøkende, med `sdk`: ett punkt i personvernerklæringen på nettsiden til bedriften mens
   * den er på («Navnet og hilsenen du skriver …»). Må være med når den lagrer noe om en person.
   */
  privacy?: string;
  /** Bedriften slår den av og på selv; tallet er plassen i listen i Funksjoner */
  selfServe?: number;
  /** Bedriften ber Tuli om den (trenger utstyr, avtaler eller egen database) */
  onRequest?: true;
  /**
   * Hvem som kan be om den, med `onRequest`: bare disse bransjene (og en bedrift uten bransje, satt opp av Tuli), eller
   * ingen (false). Uten: alle. En bedrift som har den på, ser den uansett.
   */
  offered?: false | readonly Industry[];
  /** Navnet i bestemt form, med liten bokstav, i varslene til Tuli når noen ber om den («kassen») */
  definite?: string;
  /** På med mindre den er slått av (false): det alle bedrifter har hatt fra før */
  optOut?: true;
  /** Slås på sammen med denne, og står på så lenge denne er på */
  follows?: string;
  /** Brukes bare inne i en annen, og kan ikke slås på uten den */
  needs?: string;
  /** Området i admin (src/lib/auth/roles.ts), så den som ikke har området, ikke ser dataene */
  area?: Area;
  /**
   * Plassen i menyen og søket i admin: rett før eller etter en plugin kjernen har satt der. Uten: plassen kjernen har
   * gitt den, eller sammen med de andre uten egen plass.
   */
  place?: { before: string } | { after: string };
  /** Sidene i admin hentes aldri på forhånd: der skal ingenting skje som ingen har gjort (en logg over hvem som åpnet hva) */
  noPrefetch?: true;
  /** Har opplysninger om helse, så bedriften regnes som en helsebedrift for AI-assistenter (src/lib/api/scopes.ts) */
  health?: true;
  /** Lagrer noe loven sier skal oppbevares, og hva: eieren kan ikke slette bedriften selv mens den er på */
  keepsRecords?: string;
  /** Adressen i admin til det den har om én time i booking, med nummeret på timen bak: en knapp på timen */
  bookingPage?: string;
  /** Adressene den eier: av = admin sender til oversikten, API svarer 404, nettsiden svarer 404 (src/proxy.ts) */
  routes?: readonly string[];
  /** Under adressene over, men åpne også når den er av (å melde seg av nyhetsbrevet) */
  openRoutes?: readonly string[];
  /** Handlekurven i headeren på nettsiden */
  cart?: true;
  /** Logg inn og Min side i headeren på nettsiden: kunden har noe der (ordrer, medlemskap, timer, kurs) */
  account?: true;
  /** Gir bedriften kunder, så Kunder står i menyen og på Oversikt */
  customers?: true;
  /** Tar betalt, så Betaling står under Innstillinger */
  takesPayment?: true;
  /** Hva kundene betaler med kort for, i setningen på Admin → Betaling («for nettbutikken og kurs»), og plassen i den */
  paidOnline?: { text: string; order: number };
  /** Sidene i søket øverst i admin, med ordene folk bruker om dem */
  search?: readonly PluginSearchItem[];
  /** Varseltypene i Tuli-appen for det som skjer i funksjonen (fase 3) */
  push?: readonly PluginPushKind[];
  /** Tilgangene verktøyene for AI-assistenter trenger (fase 6). To plugins kan dele en (shared-scopes.ts). */
  scopes?: readonly PluginScope[];
  /**
   * Tabellene den eier i bedriftens database (fase 5), med navnene i databasen. De står i
   * src/plugins/<id>/schema.ts (kassens i src/db/schema.ts til kassen flyttes sist), og navnene endres aldri.
   */
  tables?: readonly string[];
  /**
   * Har egne migreringer i src/plugins/<id>/drizzle/ (fase 5), for nye tabeller i src/plugins/<id>/drizzle/schema.ts
   * med prefikset <id>_ (giftCards → gift_cards_). De kjøres bare hos bedrifter som har pluginen på
   * (src/lib/tenant/migrate.ts), og lages med `PLUGIN=<id> npm run db:plugin`.
   */
  migrations?: true;
}

/** Gir manifestet tilbake med de nøyaktige verdiene, så id-ene blir typer */
export const definePlugin = <const P extends PluginManifest>(plugin: P) => plugin;
