/**
 * Builds the website into `site/dist`: the start page in German (`/`) and English (`/en/`), and the manual from
 * `docs/manual/` and `docs/deploy.md`. Every address is relative, so it works under any path; `SITE_URL` is
 * only for what needs a full one (previews of links, the 404 page). A link that leads nowhere stops the build.
 */
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, posix } from "node:path";
import { APP } from "../shared/app.ts";
import { TEXTS } from "../shared/texts.ts";
import { ROOMS, eyes, house, sky } from "./house.mjs";
import { GITHUB, escape, render } from "./markdown.mjs";
import { texts } from "./texts.mjs";

const root = join(import.meta.dirname, "..");
const dist = join(import.meta.dirname, "dist");
const SITE = (process.env.SITE_URL || "https://motom001.github.io/domusvigil/").replace(
  /\/*$/u,
  "/",
);
const LANGUAGES = ["de", "en"];
const read = (path) => readFileSync(join(root, path), "utf8");

/** The manual in reading order: source without its ending, address in German and English. */
const MANUAL = [
  ["docs/manual/README", "index", "index"],
  ["docs/manual/try", "ausprobieren", "try"],
  ["docs/deploy", "betreiben", "run"],
  ["docs/manual/status", "lage", "status"],
  ["docs/manual/faults", "stoerungen", "faults"],
  ["docs/manual/versions", "neue-versionen", "versions"],
  ["docs/manual/monitoring", "ueberwachung", "monitoring"],
  ["docs/manual/mqtt", "mqtt", "mqtt"],
  ["docs/manual/accounts", "konten", "accounts"],
  ["docs/manual/problems", "probleme", "problems"],
].map(([source, de, en]) => ({
  de: { file: `${source}.de.md`, out: `handbuch/${de}.html` },
  en: { file: `${source}.md`, out: `en/manual/${en}.html` },
}));
const HOME = { de: "index.html", en: "en/index.html" };

const written = new Map();
function write(path, content) {
  mkdirSync(dirname(join(dist, path)), { recursive: true });
  writeFileSync(join(dist, path), content);
  written.set(path, content);
}
function copy(from, to) {
  mkdirSync(dirname(join(dist, to)), { recursive: true });
  cpSync(join(root, from), join(dist, to));
  written.set(to, "");
}
const relative = (from, to) => posix.relative(posix.dirname(from), to) || posix.basename(to);

/** Width and height of a lossy WebP. */
function sizeOf(path) {
  const data = readFileSync(join(root, path));
  if (data.toString("latin1", 12, 16) !== "VP8 ") throw new Error(`${path} is no lossy WebP`);
  return { width: data.readUInt16LE(26) & 0x3fff, height: data.readUInt16LE(28) & 0x3fff };
}
const picture = (path, name, alt, shape) => {
  const { width, height } = sizeOf(`docs/manual/images/${name}.webp`);
  return `<img class="shot shot--${shape}" src="${relative(path, `images/${name}.webp`)}" alt="${escape(alt)}" width="${width}" height="${height}" loading="lazy">`;
};

function page({ path, lang, other, title, description, body, script = "", absolute = false }) {
  const t = texts[lang];
  const to = (target) => (absolute ? SITE + target : relative(path, target));
  const link = (href, name, current) =>
    `<a href="${href}"${current ? ' aria-current="page"' : ""}>${name}</a>`;
  const manual = MANUAL[0][lang].out;
  const f = t.footer;
  const switcher = LANGUAGES.map((l) =>
    l === lang
      ? `<span aria-current="true">${l.toUpperCase()}</span>`
      : `<a href="${to(other)}" lang="${l}" hreflang="${l}">${l.toUpperCase()}</a>`,
  ).join("");
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title>
<meta name="description" content="${escape(description)}">
<meta property="og:title" content="${escape(title)}">
<meta property="og:description" content="${escape(description)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${SITE}${path.replace(/index\.html$/u, "")}">
<meta property="og:image" content="${SITE}social-preview.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="${APP.colour}">
${absolute ? '<meta name="robots" content="noindex">' : `<link rel="alternate" hreflang="${lang === "de" ? "en" : "de"}" href="${SITE}${other}">`}
<link rel="icon" href="${to("logo.svg")}" type="image/svg+xml">
<link rel="apple-touch-icon" href="${to("apple-touch-icon.png")}">
<link rel="stylesheet" href="${to("site.css")}">
</head>
<body class="ba-site">
<a class="ba-site-skip" href="#content">${t.skip}</a>
<header class="ba-site-header"><div class="ba-site-wrap ba-site-header__bar">
<a class="ba-site-brand" href="${to(HOME[lang])}"><img src="${to("logo.svg")}" alt="" width="32" height="32">${APP.name}</a>
<nav class="ba-site-nav" aria-label="${APP.name}">${link(to(HOME[lang]), t.nav.start, path === HOME[lang])}${link(to(manual), t.nav.manual, path.startsWith(posix.dirname(manual)))}${link(GITHUB, t.nav.github)}</nav>
<div class="ba-site-header__end"><div class="ba-site-language" role="group" aria-label="${t.language}">${switcher}</div></div>
</div></header>
<main id="content">
${body}
</main>
<footer class="ba-site-footer"><div class="ba-site-wrap">
<div><p class="ba-site-brand"><img src="${to("logo.svg")}" alt="" width="32" height="32">${APP.name}</p><p>${f.line}</p></div>
<div><h2>${f.project}</h2><ul><li>${link(to(manual), t.manual)}</li><li>${link(GITHUB, f.source)}</li><li>${link(`${GITHUB}/blob/main/CHANGELOG.md`, f.changes)}</li><li>${link(`${GITHUB}/issues`, f.issues)}</li></ul></div>
<div><h2>${f.family}</h2><ul><li>${link("https://github.com/motom001/custoshome", "CustosHome")}</li><li>${link("https://github.com/motom001/basis-app", "basis-app")}</li></ul></div>
<div><h2>${f.legal}</h2><ul><li>${link(f.notice[1], f.notice[0])}</li><li>${link(f.privacy[1], f.privacy[0])}</li><li>${link(`${GITHUB}/blob/main/LICENSE`, f.licence)}</li></ul></div>
</div></footer>
${script}</body>
</html>
`;
}

/** What each switch does to the rooms. The first fault is on when the page opens. */
const ROOMS_OF = {
  omada: { omada: "bad" },
  internet: { fritzbox: "bad", github: "muted" },
  storage: { nas: "warn" },
  version: { jellyfin: "new" },
  custoshome: {},
};
const LIGHT_OF = {
  omada: "bad",
  internet: "bad",
  storage: "warn",
  version: "new",
  custoshome: "muted",
};

function homePage(lang) {
  const t = texts[lang];
  const path = HOME[lang];
  const app = TEXTS[lang];
  const at = (index) => relative(path, MANUAL[index][lang].out);
  const lights = {
    ...Object.fromEntries(["bad", "warn", "good", "muted"].map((l) => [l, app[`light.${l}`]])),
    new: app["part.new"],
  };
  const faults = Object.fromEntries(
    Object.entries(ROOMS_OF).map(([id, rooms]) => [
      id,
      {
        on: id === "omada",
        rooms,
        light: LIGHT_OF[id],
        title: t.faults[id].title,
        step: t.faults[id].step,
      },
    ]),
  );
  const words = {
    names: Object.fromEntries(ROOMS),
    lights,
    ...Object.fromEntries(
      ["good", "muted", "bad_one", "bad_other", "warn_one", "warn_other"].map((k) => [
        k,
        app[`sum.${k}`],
      ]),
    ),
  };
  const data = JSON.stringify({ words, faults }).replaceAll("<", "\\u003c");
  const first = t.faults.omada;
  const body = `<section class="night">${sky}
<div class="ba-site-wrap night__in">
<div class="night__head"><h1>${t.question}</h1><p>${t.lead}</p>
<div class="ba-site-buttons"><a class="ba-site-button ba-site-button--primary" href="${at(1)}">${t.tryButton}</a><a class="ba-site-button" href="${at(0)}">${t.manualButton}</a></div></div>
<div class="night__house">${house(escape(t.house))}</div>
<div class="night__play"><p id="play">${t.play}</p>
<div class="switches" role="group" aria-labelledby="play">${Object.keys(ROOMS_OF)
    .map(
      (id) =>
        `<button type="button" data-fault="${id}" aria-pressed="${id === "omada"}">${t.faults[id].name}</button>`,
    )
    .join("")}</div>
<div class="says" aria-live="polite"><p data-answer>${words.bad_one.replace("{names}", words.names.omada)}</p>
<ul data-messages><li><strong>${first.title}</strong><span class="tag tag--bad">${lights.bad}</span><span>${first.step}</span></li></ul></div>
<p class="night__note">${t.played}</p></div>
</div></section>

<section class="ba-site-band"><div class="ba-site-wrap">
<div class="intro"><h2 class="ba-site-h2">${t.lookTitle}</h2><p class="ba-site-lead">${t.look}</p></div>
<div class="screens">${picture(path, `dashboard-${lang}`, t.lookAlt, "wide")}${picture(path, `phone-${lang}`, t.phoneAlt, "phone")}</div>
</div></section>

<section class="ba-site-band ba-site-band--surface"><div class="ba-site-wrap">
<h2 class="ba-site-h2">${t.lightsTitle}</h2>
<ul class="moods">${["good", "warn", "bad", "muted"]
    .map(
      (l) =>
        `<li>${eyes(l)}<strong class="tag tag--${l}">${lights[l]}</strong><p>${t.lights[l]}</p></li>`,
    )
    .join("")}</ul>
</div></section>

<section class="ba-site-band"><div class="ba-site-wrap ba-site-split">
<div><h2 class="ba-site-h2">${t.calmTitle}</h2>
<dl class="calm">${t.calm.map(([name, text]) => `<div><dt>${name}</dt><dd>${text}</dd></div>`).join("")}</dl></div>
<div>${picture(path, `fault-${lang}`, t.faultAlt, "wide")}</div>
</div></section>

<section class="ba-site-band way"><div class="ba-site-wrap">
<h2 class="ba-site-h2">${t.wayTitle}</h2>
<ol>${t.way.map(([name, text]) => `<li><strong>${name}</strong><p>${text}</p></li>`).join("")}</ol>
<p class="way__note">${t.wayNote}</p>
</div></section>

<section class="ba-site-band"><div class="ba-site-wrap begin">
<div><h2 class="ba-site-h2">${t.startTitle}</h2><p>${t.start}</p>
<pre tabindex="0" role="region" aria-label="${t.code}"><code>docker run --rm -p 3000:3000 \\
  -e DOMUSVIGIL_DEMO=1 \\
  --read-only --tmpfs /tmp \\
  --security-opt no-new-privileges \\
  --cap-drop ALL --cap-add SETUID \\
  --cap-add SETGID --cap-add CHOWN \\
  ghcr.io/motom001/domusvigil:next</code></pre>
<p class="begin__links"><a href="${at(1)}">${t.startLinks[0]}</a><a href="${at(2)}">${t.startLinks[1]}</a></p></div>
<aside><h3 class="ba-site-h3">${t.stateTitle}</h3><p>${t.state}</p></aside>
</div></section>`;
  const script = `<script type="application/json" id="house-data">${data}</script>
<script type="module" src="${relative(path, "house.js")}"></script>
`;
  const other = HOME[lang === "de" ? "en" : "de"];
  write(
    path,
    page({
      path,
      lang,
      other,
      title: `${APP.name}: ${t.question}`,
      description: t.description,
      body,
      script,
    }),
  );
}

function manualPages(lang) {
  const t = texts[lang];
  const byFile = new Map(MANUAL.flatMap((p) => LANGUAGES.map((l) => [p[l].file, p[l].out])));
  const pages = MANUAL.map((entry) => {
    const { file, out } = entry[lang];
    const pageAt = (target) => {
      const found = byFile.get(target);
      return found && relative(out, found);
    };
    const image = (from) => {
      const to = `images/${posix.basename(from)}`;
      if (!written.has(to)) throw new Error(`${file}: ${from} is missing`);
      return { src: relative(out, to), ...sizeOf(from) };
    };
    return {
      entry,
      file,
      out,
      ...render(read(file), { root, file, pageAt, image, codeLabel: t.code }),
    };
  });
  pages.forEach(({ entry, file, out, title, html, headings }, index) => {
    const nav = pages
      .map(
        (p) =>
          `<li><a href="${relative(out, p.out)}"${p.out === out ? ' aria-current="page"' : ""}>${escape(p.title)}</a></li>`,
      )
      .join("");
    const inside = headings.filter((h) => h.depth === 2);
    const step = (p, name, side) =>
      p
        ? `<a class="${side}" href="${relative(out, p.out)}"><small>${name}</small>${escape(p.title)}</a>`
        : "";
    const body = `<div class="ba-site-wrap manual">
<nav class="manual__pages" aria-label="${t.pages}"><details><summary>${t.manual}: ${escape(title)}</summary><ol>${nav}</ol></details><ol>${nav}</ol></nav>
<article><h1>${escape(title)}</h1>
${html}
<nav class="manual__steps" aria-label="${t.manual}">${step(pages[index - 1], t.before, "before")}${step(pages[index + 1], t.after, "after")}</nav>
<p class="manual__edit"><a href="${GITHUB}/edit/main/${file}">${t.edit}</a></p>
</article>
<nav class="manual__inside" aria-label="${t.onPage}">${inside.length > 1 ? `<strong>${t.onPage}</strong><ul>${inside.map((h) => `<li><a href="#${escape(h.id)}">${escape(h.text)}</a></li>`).join("")}</ul>` : ""}</nav>
</div>`;
    const other = entry[lang === "de" ? "en" : "de"].out;
    const name = index ? `${title} · ${t.manual}` : t.manual;
    write(
      out,
      page({
        path: out,
        lang,
        other,
        title: `${name} · ${APP.name}`,
        description: t.description,
        body,
      }),
    );
  });
}

/** Pages answers every unknown address with it, whatever the path, so its links are full ones. */
function lostPage() {
  const [title, text, back] = texts.de.lost;
  const en = texts.en.lost;
  const body = `<div class="ba-site-wrap lost">${eyes("muted")}<h1>${title}</h1><p>${text}</p><p lang="en">${en[1]}</p>
<p class="ba-site-buttons"><a class="ba-site-button ba-site-button--primary" href="${SITE}">${back}</a><a class="ba-site-button" href="${SITE}en/" lang="en">${en[2]}</a></p></div>`;
  write(
    "404.html",
    page({
      path: "404.html",
      lang: "de",
      other: HOME.en,
      title: `${title} · ${APP.name}`,
      description: text,
      body,
      absolute: true,
    }),
  );
}

/** Every address inside the site leads to a file, every anchor to a place on its page. */
function checkLinks() {
  const wrong = [];
  for (const [path, content] of written) {
    if (!path.endsWith(".html")) continue;
    for (const [, address] of content.matchAll(/\b(?:href|src)="([^"]*)"/gu)) {
      const own = address.startsWith(SITE) ? address.slice(SITE.length) : address;
      if (/^[a-z]+:/u.test(own)) continue;
      const [target, hash] = own.split("#");
      const base = own === address ? posix.dirname(path) : ".";
      let to = target ? posix.join(base, target) : own === address ? path : "index.html";
      if (to.endsWith("/")) to += "index.html";
      const there = written.get(to);
      if (there === undefined || (hash && !there.includes(`id="${decodeURIComponent(hash)}"`)))
        wrong.push(`${path}: ${address}`);
    }
  }
  if (wrong.length) throw new Error(`Links that lead nowhere:\n${wrong.join("\n")}`);
}

rmSync(dist, { recursive: true, force: true });
for (const name of readdirSync(join(root, "docs/manual/images")))
  copy(`docs/manual/images/${name}`, `images/${name}`);
copy("public/logo.svg", "logo.svg");
copy("public/social-preview.png", "social-preview.png");
copy("public/icons/apple-touch-icon.png", "apple-touch-icon.png");
copy("site/browser/house.js", "house.js");
const styles = ["tokens", "web"].map((name) =>
  read(`node_modules/@basis-app/ui/src/${name === "web" ? "web/web" : name}.css`),
);
write("site.css", [...styles, read("site/site.css")].join("\n"));
for (const lang of LANGUAGES) {
  homePage(lang);
  manualPages(lang);
}
lostPage();
checkLinks();
console.log(
  `Website: ${[...written.keys()].filter((p) => p.endsWith(".html")).length} pages in site/dist`,
);
