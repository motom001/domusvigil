# DomusVigil

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/logo/logo-wordmark-dark.svg" />
  <img src="docs/logo/logo-wordmark.svg" alt="DomusVigil" height="64" />
</picture>

[English](README.md) · **Deutsch**

DomusVigil wacht über die Technik eines Zuhauses: Läuft jeder Dienst, funktioniert er richtig, gibt es Störungen, ist er aktuell? Es ist für Menschen gedacht, die ihr Heimnetz und ihre Dienste selbst betreiben, und läuft lokal.

**Stand:** erste Fassung. Die Seite **Lage** zeigt jeden Dienst des Zuhauses mit seiner Ampel, seiner Version und dem nächsten Schritt; in der Werkbank steht, was überwacht wird. DomusVigil liest alles über [CustosHome](https://github.com/motom001/custoshome) und ändert nur etwas, wenn ein Mensch das Update eines Containers startet oder ungenutzte Images löscht. Bis CustosHome verbunden ist, kann es ein ausgedachtes Zuhause zeigen.

![Das Dashboard mit einem ausgedachten Zuhause](docs/screenshots/dashboard-de.png)

**[Webseite](https://motom001.github.io/domusvigil/)** · **[Handbuch](https://motom001.github.io/domusvigil/handbuch/)**

## Ausprobieren

```sh
npm install
npm run dev
```

Im Terminal stehen die Adresse und das erste Konto (`admin@example.org` mit einem Passwort, das nur einmal gezeigt wird). Das gezeigte Zuhause ist ausgedacht. Um neu anzufangen, lösche den Ordner `.data`.

## Betreiben

```sh
docker compose up -d
docker compose logs domusvigil
```

Im Log steht einmal das erste Konto mit seinem Passwort. Danach verbindest du CustosHome in der Werkbank. Alle Schritte und der sichere Betrieb: [DomusVigil mit Docker betreiben](docs/deploy.de.md). Ohne Docker:

```sh
npm run build
npm start
```

Jede Einstellung ist freiwillig und kommt aus der Umgebung, mit `DOMUSVIGIL_` davor (`DOMUSVIGIL_PORT=8080 npm start`):

| Einstellung   | Vorgabe                 | Was es ist                                                       |
| ------------- | ----------------------- | ---------------------------------------------------------------- |
| `PORT`        | `3000`                  | Der Port                                                         |
| `DATA_DIR`    | `.data`                 | Datenbank und Server-Schlüssel; beide zusammen sichern           |
| `PUBLIC_URL`  | `http://localhost:PORT` | Die Adresse für die Menschen, etwa die deines Reverse Proxy      |
| `ADMIN_EMAIL` | `admin@example.org`     | Das erste Konto, beim ersten Start angelegt                      |
| `TRUST_PROXY` | `auto`                  | Wessen `X-Forwarded-For` zählt                                   |
| `DEMO`        | aus                     | `1` zeigt ein ausgedachtes Zuhause, bis CustosHome verbunden ist |

## Was ist wo

| Ordner    | Inhalt                                                                                                |
| --------- | ----------------------------------------------------------------------------------------------------- |
| `shared/` | Name, Bereiche, Texte auf Deutsch und Englisch, was Seite und Server austauschen                      |
| `server/` | Konten und Werkbank, zusammengesetzt in `app.ts`; die Überwachung in `watch/`                         |
| `src/`    | Die Seite im Browser                                                                                  |
| `public/` | Das Logo und seine Bilder                                                                             |
| `docs/`   | [Handbuch](docs/manual/README.de.md), [Betreiben](docs/deploy.de.md), [Personas](docs/personas.de.md) |
| `site/`   | [Die Webseite](site/README.de.md) mit dem Handbuch                                                    |

## Lizenz

[Apache-2.0](LICENSE)
