# Die Webseite

[English](README.md) · **Deutsch**

Die Webseite von DomusVigil mit ihrem Handbuch: Deutsch unter `/`, Englisch unter `/en/`. [`website.yml`](../.github/workflows/website.yml) veröffentlicht sie von `main` auf <https://motom001.github.io/domusvigil/>.

![Die Webseite von DomusVigil](../docs/screenshots/website-de.png)

![Die Startseite des Handbuchs](../docs/screenshots/manual-de.png)

| Was                                     | Wo                                                                                                         |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Seiten des Handbuchs                    | [`docs/manual/`](../docs/manual) und [`docs/deploy.de.md`](../docs/deploy.de.md), immer in beiden Sprachen |
| Ihre Reihenfolge, Bereiche und Adressen | `MANUAL` in [`shared/manual.ts`](../shared/manual.ts)                                                      |
| Worte der Startseite                    | [`texts.mjs`](texts.mjs); was die Eule sagt, kommt aus `shared/texts.ts`                                   |
| Das Eulenhaus und seine Störungen       | [`house.mjs`](house.mjs), [`browser/house.js`](browser/house.js)                                           |
| Aussehen                                | [`site.css`](site.css), Kopf, Fuß und Handbuch kommen aus `@basis-app/tooling/website`                     |

```sh
npm run site    # nach site/dist, dann index.html öffnen
```

Ein Link, der ins Leere führt, hält den Bau an. Die Seite lädt nichts von anderen und setzt keine Cookies. Nach einem Wechsel der Domain den Workflow einmal von Hand starten.
