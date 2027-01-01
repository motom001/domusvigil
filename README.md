# DomusVigil

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/logo/logo-wordmark-dark.svg" />
  <img src="docs/logo/logo-wordmark.svg" alt="DomusVigil" height="64" />
</picture>

**English** · [Deutsch](README.de.md)

DomusVigil watches over the technology of a home: is every service running, does it work properly, are there faults, is it up to date? It is meant for people who run their home network and services themselves, and it runs locally.

**Status:** first version. The page **Status** shows every service of the home with its light, its version and what to do next; the Workbench chooses what is watched. DomusVigil reads everything through [CustosHome](https://github.com/motom001/custoshome) and changes something only when a person starts an update of a container or removes unused images. Until CustosHome is connected, it can show a made-up home.

![The dashboard with a made-up home](docs/screenshots/dashboard.png)

**[Website](https://motom001.github.io/domusvigil/en/)** · **[Manual](https://motom001.github.io/domusvigil/en/manual/)**

## Try it

```sh
npm install
npm run dev
```

The terminal shows the address and the first account (`admin@example.org` with a password that is shown only once). The home it shows is made up. To start over, delete the folder `.data`.

## Run it

```sh
docker compose up -d
docker compose logs domusvigil
```

The log shows the first account and its password once. Then connect CustosHome in the Workbench. All steps, and how to run it safely: [Run DomusVigil with Docker](docs/deploy.md). Without Docker:

```sh
npm run build
npm start
```

Every setting is optional and comes from the environment, with `DOMUSVIGIL_` in front (`DOMUSVIGIL_PORT=8080 npm start`):

| Setting       | Default                 | What it is                                             |
| ------------- | ----------------------- | ------------------------------------------------------ |
| `PORT`        | `3000`                  | The port                                               |
| `DATA_DIR`    | `.data`                 | Database and server key; back up both together         |
| `PUBLIC_URL`  | `http://localhost:PORT` | The address people use, such as your reverse proxy     |
| `ADMIN_EMAIL` | `admin@example.org`     | The first account, made on the first start             |
| `TRUST_PROXY` | `auto`                  | Whose `X-Forwarded-For` counts                         |
| `DEMO`        | off                     | `1` shows a made-up home until CustosHome is connected |

## Where is what

| Folder    | Content                                                                                     |
| --------- | ------------------------------------------------------------------------------------------- |
| `shared/` | Name, areas, texts in English and German, what the page and the server tell each other      |
| `server/` | Accounts and Workbench, put together in `app.ts`; the watching in `watch/`                  |
| `src/`    | The page in the browser                                                                     |
| `public/` | The logo and its pictures                                                                   |
| `docs/`   | [Manual](docs/manual/README.md), [Running it](docs/deploy.md), [Personas](docs/personas.md) |
| `site/`   | [The website](site/README.md) with the manual                                               |

## Licence

[Apache-2.0](LICENSE)
