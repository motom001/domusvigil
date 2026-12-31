# DomusVigil

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/logo/logo-wordmark-dark.svg" />
  <img src="docs/logo/logo-wordmark.svg" alt="DomusVigil" height="64" />
</picture>

**English** · [Deutsch](README.de.md)

DomusVigil watches over the technology of a home: is every service running, does it work properly, are there faults, is it up to date? It is meant for people who run their home network and services themselves, and it runs locally.

**Status:** just started. So far there is only the scaffold with made-up notes as a placeholder; nothing is monitored yet.

## Try it

```sh
npm install
npm run dev
```

The terminal shows the address and the first account (`admin@example.org` with a password that is shown only once). The notes are made up. To start over, delete the folder `.data`.

## For people

```sh
npm run build
npm start
```

Every setting is optional and comes from the environment, with `DOMUSVIGIL_` in front (`DOMUSVIGIL_PORT=8080 npm start`):

| Setting       | Default                 | What it is                                         |
| ------------- | ----------------------- | -------------------------------------------------- |
| `PORT`        | `3000`                  | The port                                           |
| `DATA_DIR`    | `.data`                 | Database and server key; back up both together     |
| `PUBLIC_URL`  | `http://localhost:PORT` | The address people use, such as your reverse proxy |
| `ADMIN_EMAIL` | `admin@example.org`     | The first account, made on the first start         |
| `TRUST_PROXY` | `auto`                  | Whose `X-Forwarded-For` counts                     |
| `DEMO`        | off                     | `1` starts with made-up notes                      |

## Where is what

| Folder    | Content                                                     |
| --------- | ----------------------------------------------------------- |
| `shared/` | Name, areas, texts in English and German, what a note is    |
| `server/` | Accounts, Workbench and the notes, put together in `app.ts` |
| `src/`    | The page in the browser                                     |
| `public/` | The logo and its pictures                                   |
| `docs/`   | [Personas](docs/personas.md)                                |

The notes are an example of the **work area**, the place next to the Workbench where people work every day. Name it as it fits (`shared/work.ts`, `"app.work"` in `shared/texts.ts`) and replace `shared/notes.ts`, `server/notes.ts` and `src/Notes.tsx` with what your app is about; the [guide of basis-app](https://github.com/motom001/basis-app/blob/main/docs/guides/build-an-app.md) goes on from there.

## First steps on GitHub

1. Create the repository `motom001/domusvigil` and push the first commit.
2. Go through the [checklist for a new repository](https://github.com/motom001/basis-app/blob/main/docs/new-repository.md): settings, protection of `main`, security.
3. Create the labels: Actions → Labels → Run workflow.
4. Create the first milestone:

   ```sh
   gh api repos/motom001/domusvigil/milestones -f title="First version" -f description="The smallest version somebody can use every day."
   ```

5. Let the versions count by themselves (`.github/workflows/release.yml`, [rules](https://github.com/motom001/basis-app/blob/main/AGENTS.md#releases)). GitHub → Settings → Developer settings → Fine-grained tokens → Generate new token: only this repository, permissions Contents and Pull requests **Read and write**. Save it under Settings → Secrets and variables → Actions as `RELEASE_TOKEN`, and turn on Settings → General → "Allow auto-merge". From then on, every Monday a pull request raises the version from the commits since the last release; Actions → Release → Run workflow does it at once.
6. Fill in the [personas](docs/personas.md) and write the first issue.

## Licence

[Apache-2.0](LICENSE)
