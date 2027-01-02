/**
 * Builds the website into `site/dist`: the start page in German (`/`) and English (`/en/`), and the manual from
 * `docs/manual/` and `docs/deploy.md`. Header, footer and manual are those of the family
 * (`@basis-app/tooling/website`); only the start page and the page 404 are made here. Every address is relative, so
 * it works under any path; `SITE_URL` is only for what needs a full one (previews of links, the 404 page). A link
 * that leads nowhere stops the build.
 */
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, posix } from "node:path";
import { LANGUAGES, buildManual, escape, sizeOf, way, website } from "@basis-app/tooling/website";
import { APP } from "../shared/app.ts";
import { MANUAL, MANUAL_START, SITE as HERE } from "../shared/manual.ts";
import { TEXTS } from "../shared/texts.ts";
import { ROOMS, eyes, house, sky } from "./house.mjs";
import { texts } from "./texts.mjs";

const root = join(import.meta.dirname, "..");
const dist = join(import.meta.dirname, "dist");
const SITE = (process.env.SITE_URL || HERE).replace(/\/*$/u, "/");
const GITHUB = "https://github.com/motom001/domusvigil";
const HOME = { de: "", en: "en/" };

const site = website({
  app: { id: "domusvigil", name: APP.name },
  address: SITE,
  repository: GITHUB,
  home: HOME,
  manual: MANUAL_START,
  styles: ["tokens.css", "web.css", "manual.css", "site.css"],
  links: (lang) => [
    { href: `${GITHUB}/blob/main/CHANGELOG.md`, text: texts[lang].links.changes },
    { href: `${GITHUB}/issues`, text: texts[lang].links.issues },
  ],
});
const head = `<meta name="theme-color" content="${APP.colour}">\n`;

/** What stands at each address; a folder holds its `index.html`. */
const written = new Map();
const fileOf = (path) => (path === "" || path.endsWith("/") ? `${path}index.html` : path);
function write(path, content) {
  const file = fileOf(path);
  mkdirSync(dirname(join(dist, file)), { recursive: true });
  writeFileSync(join(dist, file), content);
  written.set(file, content);
}
function copy(from, to) {
  mkdirSync(dirname(join(dist, to)), { recursive: true });
  cpSync(join(root, from), join(dist, to));
  written.set(to, "");
}

const picture = (path, name, alt, shape) => {
  const file = `docs/manual/images/${name}.webp`;
  const to = `images/${name}.webp`;
  copy(file, to);
  const { width, height } = sizeOf(join(root, file));
  return `<img class="shot shot--${shape}" src="${way(path, to)}" alt="${escape(alt)}" width="${width}" height="${height}" loading="lazy">`;
};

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
  const start = way(path, MANUAL_START[lang]);
  const at = (id) => way(path, MANUAL.find((page) => page.id === id).path[lang]);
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
<div class="ba-site-buttons"><a class="ba-site-button ba-site-button--primary" href="${at("try")}">${t.tryButton}</a><a class="ba-site-button" href="${start}">${t.manualButton}</a></div></div>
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
<p class="begin__links"><a href="${at("try")}">${t.startLinks[0]}</a><a href="${at("run")}">${t.startLinks[1]}</a></p></div>
<aside><h3 class="ba-site-h3">${t.stateTitle}</h3><p>${t.state}</p></aside>
</div></section>`;
  const script = `<script type="application/json" id="house-data">${data}</script>
<script type="module" src="${way(path, "house.js")}"></script>
`;
  write(
    path,
    site.page({
      lang,
      path,
      languages: HOME,
      current: "start",
      title: `${APP.name}: ${t.question}`,
      description: t.description,
      head,
      main: body + script,
    }),
  );
}

function manual() {
  const both = (key) => ({ de: texts.de.manual[key], en: texts.en.manual[key] });
  const made = buildManual({
    root,
    repository: GITHUB,
    start: {
      path: MANUAL_START,
      title: both("title"),
      lead: both("lead"),
      example: both("example"),
    },
    pages: MANUAL,
  });
  for (const page of made.pages)
    write(
      page.path,
      site.page({
        ...page,
        current: "manual",
        title: page.file ? `${page.title} · ${APP.name}` : page.title,
        head,
      }),
    );
  for (const { from, to } of made.pictures) copy(from, to);
  for (const { path, content } of made.files) write(path, content);
}

/** Pages answers every unknown address with it, whatever the path, so its links are full ones. */
function lostPage() {
  const [title, text, back] = texts.de.lost;
  const en = texts.en.lost;
  write(
    "404.html",
    site.page({
      lang: "de",
      path: "404.html",
      base: SITE,
      languages: HOME,
      title: `${title} · ${APP.name}`,
      description: text,
      head,
      main: `<div class="ba-site-wrap lost">${eyes("muted")}<h1>${title}</h1><p>${text}</p><p lang="en">${en[1]}</p>
<p class="ba-site-buttons"><a class="ba-site-button ba-site-button--primary" href="${SITE}">${back}</a><a class="ba-site-button" href="${SITE}en/" lang="en">${en[2]}</a></p></div>`,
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
      if (to.endsWith("/")) to = posix.join(to, "index.html");
      const there = written.get(to);
      if (there === undefined || (hash && !there.includes(`id="${decodeURIComponent(hash)}"`)))
        wrong.push(`${path}: ${address}`);
    }
  }
  if (wrong.length) throw new Error(`Links that lead nowhere:\n${wrong.join("\n")}`);
}

rmSync(dist, { recursive: true, force: true });
copy("public/logo.svg", "logo.svg");
copy("site/browser/house.js", "house.js");
const require = createRequire(import.meta.url);
for (const [name, from] of [
  ["tokens.css", "@basis-app/ui/tokens.css"],
  ["web.css", "@basis-app/ui/web.css"],
  ["manual.css", "@basis-app/tooling/website/manual.css"],
])
  write(name, readFileSync(require.resolve(from), "utf8"));
write("site.css", readFileSync(join(import.meta.dirname, "site.css"), "utf8"));
for (const lang of LANGUAGES) homePage(lang);
manual();
lostPage();
checkLinks();
console.log(
  `Website: ${[...written.keys()].filter((p) => p.endsWith(".html")).length} pages in site/dist`,
);
