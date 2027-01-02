# Working rules for DomusVigil

**English** · [Deutsch](AGENTS.de.md)

The [rules of the family](https://github.com/motom001/basis-app/blob/main/AGENTS.md) hold here: language, commits and pull requests, issues, personal data, CI, operations. This file adds only what is special to DomusVigil.

- **What every app has** stays: the work area next to the Workbench (name it as it fits, at least two columns), My account as a window, the picture or initials beside the name, the search over the Workbench, passkeys, the version card that leads to the versions ([rules](https://github.com/motom001/basis-app/blob/main/AGENTS.md#what-every-app-has)).
- **Personas:** [docs/personas.md](docs/personas.md). Every issue names one.
- **Check before a pull request:** `npm run check`.
- **Settings** from the environment start with `DOMUSVIGIL_`; none is required (`server/settings.ts`).
- **Versions** count as in the [rules](https://github.com/motom001/basis-app/blob/main/AGENTS.md#releases), by the weekly release pull request (`.github/workflows/release.yml`); nobody raises them by hand. Another way is fine: describe it here.
- **Sign-in protection stands under Settings,** not beside Users: whoever runs the home looks for it where the other settings are, and "Users" stays a list of people. Its content is that of the family (`shared/areas.ts`).
- **The reading interface has one key of its own,** outside accounts and rights: it belongs to no person, opens four questions and nothing else, and every tool only reads. CustosHome asks with it for the whole home, so it must not end with somebody's account. Only its hash is kept (`server/reader.ts`).
- **Maintenance mode does not stop the watching:** a fault in that time would stay unnoticed, and Home Assistant would report DomusVigil as silent.
- **What more than one app needs** goes into basis-app as a package, not into this repository.
