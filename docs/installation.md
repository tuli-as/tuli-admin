# Run the platform yourself

From an empty machine to a business that works, with a website, an admin and logins. Part 1 takes about ten minutes
and needs no accounts with anyone. Part 2 is what you need to put it online.

## 1. On your own machine

You need [Node.js](https://nodejs.org) 24 and [Postgres](https://www.postgresql.org/download/) 16 or newer, running
on the machine.

**Packages and database**

```bash
npm ci
createdb plattform_dev
cp .env.local.example .env.local
```

**Settings.** Open `.env.local`, and fill in this:

| Name | What you write |
| --- | --- |
| `PLATFORM_DATABASE_URL` | `postgres://<user>@localhost:5432/plattform_dev`. The user is the one you ran `createdb` as |
| `PLATFORM_SECRET_KEY` | What `openssl rand -base64 32` prints. It encrypts the businesses' keys, so keep it safe |
| `SIM_PASSWORD` | A password of at least 10 characters, for the made-up business below |

**The register.** This is the database that keeps track of the businesses. Each business also gets its own database.

```bash
npx drizzle-kit migrate --config drizzle.platform.config.ts
```

**A made-up business with content.** It gets made-up products, treatments and an article, and its website is
published.

```bash
npm run sim -- new hudklinikk
npm run sim -- fill sim-hudklinikk
npm run dev
```

- The website: `http://sim-hudklinikk.localhost:3000`
- The admin: `http://sim-hudklinikk.localhost:3000/admin`. The owner's e-mail address is printed when the business is
  created, and the password is `SIM_PASSWORD`.

**Your own business.** The command asks for a password for the owner. The organisation number is nine digits.

```bash
npm run tenant -- provision min-bedrift "Min Bedrift AS" 999999999 eier@example.com "Kari Nordmann" butikk
```

Log in at `http://min-bedrift.localhost:3000/admin`. «Kom i gang» on Oversikt (Getting started on the overview) shows
what is left before the website can be published. The industries you can choose are printed if you type one that
doesn't exist.

**E-mail.** Without a key, nothing is sent, and login codes are written in the terminal where `npm run dev` runs. With
`PLATFORM_RESEND_API_KEY`, all e-mail from your machine goes only to `PLATFORM_CONTACT_EMAIL`, never to a customer.

**Cleaning up:** `npm run sim -- reset --all` deletes the made-up businesses, and
`npm run tenant -- deprovision min-bedrift` deletes your own.

## 2. Online

**This part has not been tried from scratch.** It describes what the code needs. Tuli itself runs on Vercel and Neon,
and other hosts are not supported: a database on another machine has to be at Neon.

1. **The domain.** Each business gets the address `<business>.<your domain>`, and the platform itself uses
   `app.<your domain>`. Point `*.<your domain>` to the project on Vercel.
2. **The register:** a separate database at Neon. Put its address in `PLATFORM_DATABASE_URL`, and run the migration
   from part 1.
3. **Environment variables** in the project on Vercel, and in the file `.env.platform.local` on your machine (never in
   git):

| Name | Required? | What it is |
| --- | --- | --- |
| `PLATFORM_DATABASE_URL`, `PLATFORM_SECRET_KEY` | Yes | The register and the encryption key |
| `PLATFORM_DOMAIN` | Yes | Your domain, for example `my-platform.com` |
| `NEON_API_KEY` | Yes | Creates the database for each new business |
| `CRON_SECRET` | Yes | Lets Vercel run the scheduled jobs in `vercel.json` |
| `PLATFORM_NAME`, `PLATFORM_OPERATOR` | When you run it for others | The name, and the company that is the data processor. The company is named in the businesses' privacy policy |
| `PLATFORM_CONTACT_EMAIL` | Recommended | Where the businesses write when they need help. Otherwise `post@<your domain>` |
| `PLATFORM_RESEND_API_KEY`, `PLATFORM_EMAIL_FROM_ADDRESS` | For e-mail | The key at Resend, and an address on a domain verified there |
| `PLATFORM_BLOB_READ_WRITE_TOKEN` | For images | Storage at Vercel Blob |
| `BLOB_IMAGE_HOSTS` | Recommended | The Blob stores images may be shown from, separated by commas (`<id>.public.blob.vercel-storage.com`). Without it, image optimisation accepts every store at Vercel. Read at build time |
| `PLATFORM_ADMIN_EMAILS` | No | People who should get into the admin of every business, separated by commas |
| `PLATFORM_GOOGLE_CLIENT_ID`, `PLATFORM_GOOGLE_CLIENT_SECRET`, `PLATFORM_AUTH_SECRET` | For Google | See below |

4. **The first business:** `npm run tenant:prod -- provision …`, as in part 1.

**«Fortsett med Google»** (Continue with Google) shows on the login page only when the three keys are set. Create an
OAuth client in Google Cloud, and add `https://app.<your domain>/api/auth/callback/google` as an authorised address (and
`http://localhost:3000/api/auth/callback/google` for your machine). `PLATFORM_AUTH_SECRET` is what
`openssl rand -base64 32` prints. All businesses use the same client.

## When the schema changes

A new version may have new migrations. Run them before you switch to the new code:

```bash
npx drizzle-kit migrate --config drizzle.platform.config.ts
npm run migrate
```

The second one goes through the databases of all active businesses. It is safe to run more than once.

## What is not included

- **The cash register and the journal.** They are regulated, and only exist at Tuli.
- **Sign-up, subscriptions, the operations panel and the mobile app**, which belong to Tuli's service. Here, businesses
  are created with the command above, and nobody pays for the platform.
- **Texts the businesses are responsible for:** read through the privacy policy and the terms of sale before a website
  is published. They are written for how Tuli runs the platform.
