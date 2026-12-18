# Create a plugin

The guide for anyone who wants to build a plugin for Tuli with `@tuli/plugin-sdk`. The example is
`examples/gjestebok/` (a guestbook): visitors write a note, the business approves it, and it shows on the website.
Read it alongside this guide.

The code is public, and plugins from others are reviewed by Tuli before they are taken into the build (section 7).

## How it works

A plugin is a folder, `src/plugins/<id>/`, in the platform. It is built together with everything else, and the
business turns it on itself under Funksjoner (Features). Its tables are then created in the business's own database,
and its pages open. If it is turned off, the pages close and the data stays.

The plugin only uses `@tuli/plugin-sdk`, never the files in the core or in other plugins. A test stops it otherwise.
**The test is not a security barrier.** The plugin runs in the same server as everything else, and raw SQL can reach
the whole business database. That is why someone at Tuli reads all the code before a plugin is taken in, and at every
change.

## The files

| File | What it does | Required? |
| --- | --- | --- |
| `plugin.ts` | The manifest: name, permissions, addresses | Yes |
| `admin.ts` | The menu item, the card under Funksjoner and «Slik fungerer det» (How it works) | Yes |
| `drizzle/schema.ts` | Its own tables | When it stores something |
| `pages/admin/…`, `pages/site/…` | The pages in the admin and on the website | When it has pages |
| `site.ts` and `blocks.tsx` | The section on the front page and the links in the menu | When it shows on the website |
| `server.ts` | The overview, «Kom i gang» (Getting started), the admin notifications and search | No |
| `jobs.ts` | What runs at fixed times | No |
| `payments.ts` | What happens when a customer has paid | With the `betaling` permission |
| `tools.ts` | Tools for AI assistants | With the `ai` permission |

## 1. The manifest

```ts
import { definePlugin } from "@tuli/plugin-sdk";

export default definePlugin({
  id: "gjestebok",
  label: "Gjestebok",
  description: "Hilsener fra besøkende, som vises på nettsiden når bedriften har godkjent dem.",
  sdk: 1,
  publisher: "Firmaet ditt AS",
  access: ["data"],
  selfServe: 90,
  area: "kunder",
  routes: ["/gjestebok", "/admin/gjestebok"],
  migrations: true,
});
```

- `id` is stored by the businesses and never changes. Letters only, starting with a lower-case one.
- `publisher` and `access` are shown to the owner under Funksjoner, above the switch.
- `area` is the area in the admin. A staff member without that area doesn't see the plugin.
- `routes` are all the addresses the plugin owns. They are closed when it is off.
- `privacy` must be there when the plugin stores anything about a person. The text becomes a point in the privacy
  policy on the business's website.

All fields are explained in `src/plugins/define.ts`.

## 2. Permissions

Only ask for what the plugin uses. The manifest and the code must match, or the test fails. The third column is what
the owner sees, in Norwegian.

| Permission | Part of the SDK | What the owner sees |
| --- | --- | --- |
| `data` | `db` | Lagrer og leser data i databasen deres |
| `kunder` | `customers` | Ser navn og e-post til kunden som er logget inn |
| `epost` | `email` | Sender e-post fra bedriften |
| `varsler` | `push` | Sender varsler til telefonene deres |
| `betaling` | `payments` | Tar betalt av kundene på nett, til kontoen deres |
| `ai` | `tools` | Gir verktøy til AI-assistenter dere lager en nøkkel til |
| `nett` | `http` | Henter fra og sender til andre tjenester på nettet |

These parts need no permission:

- `@tuli/plugin-sdk`: the manifest, kroner and Norwegian time
- `@tuli/plugin-sdk/admin`: the menu and the card under Funksjoner
- `@tuli/plugin-sdk/site`: sections and links on the website
- `@tuli/plugin-sdk/blocks`: how the sections are drawn
- `@tuli/plugin-sdk/server`: the business, roles, settings and jobs
- `@tuli/plugin-sdk/ui`: buttons, lists and forms like the rest of the admin

Of npm packages it can use `react`, `next/navigation`, `next/link`, `next/image`, `lucide-react`, `drizzle-orm`,
`drizzle-orm/pg-core`, `zod` and `server-only`.

It can't use `fetch` (use `outsideFetch` with the `nett` permission), `process`, `eval` or `dangerouslySetInnerHTML`.
It never gets the business's keys, and there is no permission for the cash register, the journal or other businesses.

The check (`src/plugins/sdk-check.ts`) reads every file in the folder, including JavaScript and the tests. It also
stops:

- `constructor`, `prototype`, `Reflect`, `Proxy`, `WebAssembly`, `self` and `import.meta`
- lookups with a name made while the code runs (`x[name]`). Fixed strings and numbers are fine (`x["a"]`, `list[0]`);
  otherwise use `Map`, `.at()` or `.find()`
- `setTimeout` and `setInterval` with anything other than a function

With the `data` permission it only uses its own tables, through the queries in `drizzle-orm`. It can't use raw SQL
(`sql`), `pgSchema` or tables with other names, and `db()` also stops queries against other tables while it runs.

## 3. Rules for the code

- **Admin pages** start with `requireAdminPage()`.
- **A server action is an open address.** In the admin it starts with `requireAdmin("/admin/…")`. On the website it
  starts with `pluginIsOn("<id>")` and `customerGate()`, and checks everything it receives.
- **Forms open to everyone** need a limit, so nobody can fill the database. See `MAKS_VENTER` in the example.
- **Tables** start with the id (`gjestebok_…`, and `minPlugin` gives `min_plugin_…`). Never change a migration that
  is in use; make a new one.
- **Notifications** show on a locked phone: never names, messages or what someone bought.
- **`paid` in `payments.ts`** can arrive more than once for the same payment, so it has to handle that.
- **AI tools** don't pass on text from strangers, because it can trick the assistant into doing something.
- **Keys** don't belong in the code or in `pluginSettings`, which stores values as they are.
- **Text people see** is in Norwegian Bokmål and only says what the plugin actually does.

## 4. Add it to the platform

Feel free to try with the example first: `cp -R examples/gjestebok src/plugins/`.

1. Add the plugin last in the list in each collection file it has a file for: always `registry.ts` and `admin.ts`,
   and `site.ts`, `blocks.ts`, `server.ts`, `jobs.ts`, `payments.ts` and `tools.ts` when it has them. They are all in
   `src/plugins/`.
2. Make one file per page in `src/app`, because Next.js needs it there. Admin pages:

   ```ts
   // src/app/admin/(beskyttet)/gjestebok/page.tsx
   export { default, metadata } from "@/plugins/gjestebok/pages/admin/page";
   export const dynamic = "force-dynamic";
   ```

   Website pages:

   ```ts
   // src/app/sites/[tenant]/(shop)/gjestebok/page.tsx
   import Page from "@/plugins/gjestebok/pages/site/page";
   import { visitorPage } from "@/lib/tenant/visitors";

   export { metadata } from "@/plugins/gjestebok/pages/site/page";
   export default visitorPage(Page);
   export const revalidate = 300;
   ```

   `visitorPage` keeps the content from visitors until the website is published. If the page has
   `generateMetadata`, it goes through `visitorMetadata`. `src/lib/tenant/visitors.test.ts` stops a page that lacks
   it.

3. If it has tables, generate the SQL after every change to `drizzle/schema.ts`:

   ```bash
   PLUGIN=gjestebok npm run db:plugin
   ```

4. If it has jobs, each of them must also be in `vercel.json`, with the same schedule.

## 5. Try it locally

Turn it on for a local test business (`npm run sim`). That creates the tables too:

```bash
npm run tenant -- modules sim-frisor +gjestebok
```

Then go through this in the browser:

- The card under Funksjoner, with «Laget av» (Made by) and the permissions
- The menu item and the page in the admin, also with no data
- The page on the website and the section on the front page
- The privacy policy
- That the pages are closed when it is off (this can take up to a minute)
- Mobile

## 6. The tests

```bash
npx tsc --noEmit
```

```bash
npm run lint
```

```bash
npm test
```

`sdk.test.ts` tells you what's wrong when the plugin goes outside the SDK. Some tests make sure the menu, the website
and the lists are as before, and they always fail when a plugin is added:

1. Regenerate the expected results:

   ```bash
   SKRIV_FASIT=1 npx vitest run src/plugins
   ```

2. Add the plugin to the lists in `registry.test.ts` and, if it has notifications, `varsler.test.ts`.
3. Run the tests again, and read the changes to the expected results. Only new lines, the cases called «alle …» (all)
   and the combined lists (for example «blokker», blocks) should have changed. If «ingen» (none), «bare booking» (only
   booking) or an industry has changed, businesses without the plugin will notice it, and something is wrong.

## 7. Review at Tuli

Before a plugin from someone else is taken in, someone at Tuli reads all the code and answers yes to all of this:

- [ ] Does it only do what its description and permissions say?
- [ ] Does the check pass with no exceptions (no raw SQL, no tables with other names)?
- [ ] Are all server actions checked, both the role and what comes in?
- [ ] Is it clear which other services it talks to, and what it sends there?
- [ ] Does it have `privacy` if it stores anything about a person, and can the business delete it?
- [ ] Are the migrations only new tables with the plugin's own name? The check stops anything else in `drizzle/*.sql`.
- [ ] Are `openRoutes` only its own addresses? The check stops `/admin` and others'.
- [ ] Has Tuli tried it on its own test business?
- [ ] Has Tuli said yes?
