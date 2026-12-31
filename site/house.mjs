/**
 * The house of the start page: the logo's owl, with rooms below its face. Each room is a service of the
 * made-up home; `browser/house.js` changes its light and the eyes.
 */
const THINGS = {
  fritzbox: `<path class="line" d="M38 52V24M84 52V24"/><rect class="thing" x="24" y="50" width="74" height="20" rx="5"/><path class="cut" d="M36 60h6M50 60h6M64 60h6"/>`,
  omada: `<path class="line" d="M61 0v10"/><path class="thing" d="M31 10h60l-6 13H37z"/><path class="line" d="M44 36q17 13 34 0M35 47q26 20 52 0M26 58q35 27 70 0"/>`,
  home_assistant: `<path class="line" d="M61 0v24"/><path class="thing" d="M47 24h28l15 26H32z"/><path class="thing" d="M52 54a9 9 0 0 0 18 0z"/><path class="line" d="M20 78h82"/>`,
  jellyfin: `<rect class="thing" x="20" y="14" width="82" height="50" rx="5"/><path class="cut-fill" d="M53 27l20 12-20 12z"/><path class="line" d="M44 74h34"/>`,
  nas: `<rect class="thing" x="34" y="14" width="54" height="62" rx="6"/><path class="cut" d="M46 26v30M56 26v30M66 26v30M76 26v30M46 67h8"/>`,
  github: `<rect class="thing" x="30" y="16" width="62" height="42" rx="5"/><path class="line" d="M18 68h86"/><path class="cut" d="M48 28v18M48 40q22 0 22-10"/><circle class="cut-fill" cx="48" cy="26" r="4"/><circle class="cut-fill" cx="48" cy="48" r="4"/><circle class="cut-fill" cx="70" cy="28" r="4"/>`,
};

export const ROOMS = [
  ["fritzbox", "FRITZ!Box"],
  ["omada", "Omada"],
  ["home_assistant", "Home Assistant"],
  ["jellyfin", "Jellyfin"],
  ["nas", "NAS"],
  ["github", "GitHub"],
];

const room = ([id, name], index) => {
  const x = 120 + (index % 3) * 140;
  const y = 322 + Math.floor(index / 3) * 128;
  return `<g class="room" data-room="${id}" data-light="good" transform="translate(${x - 61} ${y})">
<rect class="pane" width="122" height="84" rx="10"/>${THINGS[id]}
<g class="lamp"><circle cx="114" cy="6" r="15"/><text x="114" y="12"></text></g>
<text class="name" x="61" y="105">${name}</text></g>`;
};

/** One eye around 0,0: the lid comes down as far as the mood says. */
const eye = (x, y, id) => `<g transform="translate(${x} ${y})">
<clipPath id="${id}"><circle r="56"/></clipPath>
<circle class="socket" r="56"/><circle class="iris" r="23"/>
<g clip-path="url(#${id})"><rect class="lid" x="-60" y="-172" width="120" height="116"/></g>
<path class="closed" d="M-44 2q44 30 88 0"/></g>`;

export const house = (
  label,
) => `<svg class="house" viewBox="0 0 520 600" role="img" aria-label="${label}" data-mood="bad">
<path class="wall" d="M260 24L496 212V556Q496 584 468 584H52Q24 584 24 556V212Z"/>
<g class="face">${eye(174, 214, "eye-l")}${eye(346, 214, "eye-r")}
<path class="beak" d="M238 262H282L260 298Z"/></g>
${ROOMS.map(room).join("\n")}</svg>`;

/** Only the eyes, for the four states. */
export const eyes = (
  mood,
) => `<svg class="eyes" viewBox="0 0 260 124" aria-hidden="true" data-mood="${mood}">
${eye(66, 62, `eyes-${mood}-l`)}${eye(194, 62, `eyes-${mood}-r`)}</svg>`;

/** Sky, moon and hills behind the house. */
const STARS = [
  [180, 34, 2],
  [470, 24, 1.5],
  [760, 60, 2],
  [830, 190, 1.5],
  [900, 110, 2.5],
  [960, 270, 2],
  [1010, 50, 1.5],
  [1180, 130, 2],
  [1270, 250, 1.5],
  [1400, 220, 2],
  [1440, 60, 2.5],
  [1540, 160, 2],
];
export const sky = `<svg class="sky" viewBox="0 0 1600 800" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
<g fill="#ffe2b0">${STARS.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join("")}</g>
<path fill="#ffd98f" d="M1338 62a46 46 0 1 0 40 66a40 40 0 0 1-40-66z"/>
<path fill="#6b1d42" d="M0 600Q220 500 480 570T960 540T1600 560V800H0Z"/>
<g fill="#5a1737"><path d="M796 590v-58l36-29 36 29v58z"/><path d="M1376 590v-62l40-32 40 32v62z"/></g>
<g fill="#ffc14d"><path d="M812 548h14v14h-14zM838 548h14v14h-14zM1394 544h16v16h-16zM1422 544h16v16h-16z"/></g>
<path fill="#4a1230" d="M0 680Q300 590 700 650T1600 640V800H0Z"/>
<path fill="#2f0a1d" d="M0 760Q500 700 1000 735T1600 740V800H0Z"/></svg>`;
