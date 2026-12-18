# Tuli

**The open-source admin for small businesses.** Website, bookings, online shop, courses, gift cards and a customer
club, run from one admin panel. One codebase serves many businesses, and each one gets its own domain, its own
database and its own keys.

[![Check](https://github.com/tuli-as/tuli-admin/actions/workflows/sjekk.yml/badge.svg)](https://github.com/tuli-as/tuli-admin/actions/workflows/sjekk.yml)
[![License: AGPL-3.0-only](https://img.shields.io/badge/license-AGPL--3.0--only-blue)](LICENSE)

Tuli is made in Norway by [Tuli Technologies AS](https://tuli.no). The same code runs the hosted service at
[tuli.no](https://tuli.no).

![The admin home of a made-up business: getting started, what needs attention, sales and a calendar](docs/images/admin.png)

## What a business gets

| | |
| --- | --- |
| **Website** | One shared template. The owner picks colours, fonts, texts and images in the builder, previews the draft and publishes when ready |
| **Bookings** | Customers book online. Services, staff, shifts, resources and closed days, with payment online or at the venue |
| **Treatments** | A page for each treatment, with its price list |
| **Online shop** | Products, variants, stock, orders and shipping labels for Bring and PostNord |
| **Payments** | Cards, Klarna, Apple Pay and Google Pay through Stripe, paid straight to the business's own account |
| **Courses and events** | Seats, payment at sign-up and a waiting list |
| **Gift cards** | Digital gift cards for the venue and the online shop |
| **Customer club** | Members with benefits and bonus points |
| **Campaigns and newsletter** | Offers on the website, and e-mail to customers who have said yes |
| **Blog, pages and discount codes** | Articles, custom pages and codes with rules |
| **VAT report** | Sales and VAT per period, as CSV for the accountant |
| **Statistics** | Visits, Google searches and what sells. Visits are counted without cookies |
| **Roles** | Owners and staff, each limited to the areas they need |
| **Your own AI assistant** | Connect Claude or another assistant that supports MCP, with a key the owner creates |

## See it

The screenshots show Glød Hudpleie, a made-up business created with `npm run sim`, as described under
[Get started](#get-started).

| | |
| --- | --- |
| ![The website of the made-up business](docs/images/website.png) | ![The editor, with the website and the buttons to save and publish](docs/images/editor.png) |
| **The website.** One template, in the business's colours and fonts | **The editor.** Changes go into a draft, and nothing is public until you publish |
| ![The features overview, grouped by what the business wants to do](docs/images/features.png) | ![The product list with stock, prices and status](docs/images/products.png) |
| **Features.** Turned on and off by the business, with a guide per industry | **The online shop.** Products, variants and stock |

<p>
  <img src="docs/images/website-phone.png" alt="The website on a phone" width="260">
  &nbsp;
  <img src="docs/images/admin-phone.png" alt="The admin on a phone, with a tab bar at the bottom" width="260">
</p>

The admin works on phones and tablets too, with a tab bar at the bottom. The interface, e-mails and rules are
Norwegian today: Norwegian Bokmål, Norwegian VAT, Bring and PostNord, and organisation numbers from the Norwegian
business register.

## Get started

You need [Node.js](https://nodejs.org) 24 and [Postgres](https://www.postgresql.org/download/) 16 or newer.

```bash
npm ci
createdb plattform_dev
cp .env.local.example .env.local   # then fill in three values, see docs/installation.md
npx drizzle-kit migrate --config drizzle.platform.config.ts
npm run sim -- new hudpleie
npm run sim -- fill sim-hudpleie
npm run dev
```

Open `http://sim-hudpleie.localhost:3000` to see the website of Glød Hudpleie, a made-up skin care salon, and add
`/admin` for its admin. The full guide, including how to run it online, is [docs/installation.md](docs/installation.md).

**Don't want to run it yourself?** Tuli hosts it for businesses in Norway at [tuli.no](https://tuli.no), and takes care
of servers, updates, e-mail and payments. Prices are at [tuli.no/priser](https://tuli.no/priser).

## Build a plugin

Every feature above is a plugin in `src/plugins/<id>`, and each business turns them on and off. You can build your own
with `@tuli/plugin-sdk`, which is MIT-licensed. Start with [docs/creating-a-plugin.md](docs/creating-a-plugin.md) and
the example in `examples/gjestebok/`: a guestbook where visitors leave a note, and the business approves it before it
shows on the website.

## How it fits together

- **Businesses** are listed in the register (`src/db/platform-schema.ts`). `src/proxy.ts` finds the business from the
  domain.
- **Websites** use one shared template (`src/app/sites/[tenant]`), which the owner changes in the builder.
- **The admin** is in `src/app/admin`.
- **Features** are plugins in `src/plugins/<id>`.
- **`src/closed`** is what Tuli adds on top, and is empty here. `src/closed/platform.ts` reads who operates the
  platform from the environment.

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the development server |
| `npm run build` | Builds for production |
| `npm test` | Runs the tests |
| `npm run lint` | Runs ESLint |
| `npm run tenant -- list` | Lists the businesses in the register |

Built with Next.js (App Router), React, TypeScript, Tailwind CSS, Postgres with Drizzle, Better Auth, Stripe and Resend.

## What is not included

Some parts exist only in the hosted service at tuli.no:

- **The cash register and the patient journal.** Both are regulated in Norway, and Tuli answers for them as the
  supplier.
- **Sign-up, subscriptions, the operations panel and the mobile app**, which belong to Tuli's own service. Here you
  create businesses with a command, and nobody pays for the platform.

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first. Before a change can be taken in, you accept
the contributor agreement in [CLA.md](CLA.md). A bot on your pull request shows you how.

Found a security issue? Tell us privately, as described in [SECURITY.md](SECURITY.md).

## License

- **The core and the open plugins:** [AGPL-3.0](LICENSE), version 3 only (`AGPL-3.0-only`). If you offer a modified
  version as a network service, you must share your changes.
- **`src/plugin-sdk/` and `examples/`:** [MIT](src/plugin-sdk/LICENSE), so it's easy to build plugins.
- **The industry images, fonts and packages** have their own licences: [THIRD-PARTY.md](THIRD-PARTY.md).
- **A commercial licence** without AGPL's obligations is available on request. Write to hei@tuli.no.

The licence does not give you the right to use the name Tuli or the flower in `public/tuli/`, for example for a service
you run yourself.
