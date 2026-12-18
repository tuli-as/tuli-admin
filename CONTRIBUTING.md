# Contributing

Thanks for wanting to help. The licence is described in [README.md](README.md#license).

Before a change from you can be taken in, you accept the contributor agreement, a Harmony agreement. You keep the
copyright, and Tuli may use your contribution under any licence. What it says, and how you accept it, is in
[CLA.md](CLA.md).

## Getting started

- [README.md](README.md) explains how the code fits together.
- [docs/installation.md](docs/installation.md) takes you from an empty machine to a business that works.
- [docs/creating-a-plugin.md](docs/creating-a-plugin.md) and `examples/gjestebok/` show how a plugin is made. A plugin
  only uses `@tuli/plugin-sdk`, never the files in the core or in other plugins.

## Sending a change

- Accept the [contributor agreement](CLA.md) the first time. The bot on your pull request shows you how.
- One thing per pull request, with a few words on what it does and why.
- Run `npm test`, `npx tsc --noEmit` and `npm run lint` before you send it.
- Someone at Tuli reads all the code before it is taken in, also for every change to a plugin. A plugin runs in the
  same server as everything else and can reach the whole business database, so the tests alone are not enough.
- Pull requests are not merged here. Your change is added to Tuli's own repository and comes back here with the next
  copy.

## Rules for the code

- **No keys** in the code, in commits or in tests. `.env.local.example` shows which ones exist.
- **No real businesses or people.** Use made-up names, like Linde Hudklinikk, in code, comments and tests.
- **Nothing for a single business in the code.** What one business needs becomes a setting or part of a plugin, so
  everyone can use it.
- **`src/closed` is empty here.** It is what Tuli adds on top, and the open code has to work without it.
- **The cash register and the journal are not included.** They are regulated, and Tuli answers for them.
- **Text people see** in the admin and on the websites is in Norwegian Bokmål for now, and only says what the code
  actually does.

## Security issues

Tell Tuli directly, not in an issue or a pull request, so the issue can be fixed before others see it. How is
described in [SECURITY.md](SECURITY.md).
