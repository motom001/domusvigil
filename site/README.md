# The website

**English** · [Deutsch](README.de.md)

The website of DomusVigil with its manual: German at `/`, English at `/en/`. [`website.yml`](../.github/workflows/website.yml) publishes it from `main` to <https://motom001.github.io/domusvigil/>.

![The website of DomusVigil](../docs/screenshots/website-de.png)

| What                         | Where                                                                                                |
| ---------------------------- | ---------------------------------------------------------------------------------------------------- |
| Pages of the manual          | [`docs/manual/`](../docs/manual) and [`docs/deploy.md`](../docs/deploy.md), always in both languages |
| Their order and addresses    | `MANUAL` in [`build.mjs`](build.mjs)                                                                 |
| Words of the start page      | [`texts.mjs`](texts.mjs); what the owl says comes from `shared/texts.ts`                             |
| The owl house and its faults | [`house.mjs`](house.mjs), [`browser/house.js`](browser/house.js)                                     |
| Look                         | [`site.css`](site.css), on top of `web.css` of `@basis-app/ui`                                       |

```sh
npm run site    # into site/dist, then open index.html
```

A link that leads nowhere stops the build. The site loads nothing from others and sets no cookies. After a change of domain run the workflow once by hand.
