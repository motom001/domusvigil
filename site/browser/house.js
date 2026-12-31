/** The house on the start page: switch something off and read what DomusVigil would say, in its own words. */
const { words, faults } = JSON.parse(document.getElementById("house-data").textContent);
const house = document.querySelector(".house");
const rooms = new Map([...house.querySelectorAll("[data-room]")].map((r) => [r.dataset.room, r]));
const answer = document.querySelector("[data-answer]");
const list = document.querySelector("[data-messages]");
const switches = [...document.querySelectorAll("[data-fault]")];
const SIGN = { bad: "!", warn: "!", muted: "?", new: "↑", good: "" };

/** The same rules as in the app: broken before noticeable, and without CustosHome nothing is known. */
function sentence(lights) {
  if (faults.custoshome.on) return words.muted;
  const of = (light) => [...lights].filter(([, l]) => l === light).map(([id]) => words.names[id]);
  const kind = of("bad").length ? "bad" : "warn";
  const names = of(kind);
  if (!names.length) return words.good;
  return words[names.length === 1 ? `${kind}_one` : `${kind}_other`]
    .replace("{count}", String(names.length))
    .replace("{names}", names.join(", "));
}

function message({ title, step, light }) {
  const item = document.createElement("li");
  const tag = document.createElement("span");
  tag.className = `tag tag--${light}`;
  tag.textContent = words.lights[light];
  const name = document.createElement("strong");
  name.textContent = title;
  const next = document.createElement("span");
  next.textContent = step;
  item.append(name, tag, next);
  return item;
}

function show() {
  for (const button of switches) {
    const { on } = faults[button.dataset.fault];
    button.setAttribute("aria-pressed", String(on));
  }
  const up = Object.values(faults).filter((fault) => fault.on);
  const lights = new Map([...rooms.keys()].map((id) => [id, "good"]));
  for (const fault of up)
    for (const [id, light] of Object.entries(fault.rooms)) lights.set(id, light);
  if (faults.custoshome.on) for (const id of lights.keys()) lights.set(id, "muted");
  for (const [id, room] of rooms) {
    room.dataset.light = lights.get(id);
    room.querySelector(".lamp text").textContent = SIGN[lights.get(id)];
  }
  const all = new Set(lights.values());
  house.dataset.mood =
    ["muted", "bad", "warn"].find((l) => (l === "muted" ? faults.custoshome.on : all.has(l))) ??
    "good";
  answer.textContent = sentence(lights);
  const told = faults.custoshome.on ? [faults.custoshome] : up;
  list.replaceChildren(...told.map(message));
}

for (const button of switches)
  button.addEventListener("click", () => {
    const fault = faults[button.dataset.fault];
    fault.on = !fault.on;
    show();
  });

// The eyes follow the pointer.
if (matchMedia("(pointer: fine) and (prefers-reduced-motion: no-preference)").matches) {
  const irises = [...house.querySelectorAll(".iris")];
  addEventListener("pointermove", ({ clientX, clientY }) => {
    const box = house.getBoundingClientRect();
    const x = clientX - (box.left + box.width / 2);
    const y = clientY - (box.top + box.height * 0.36);
    const far = Math.hypot(x, y) || 1;
    const by = Math.min(20, far / 12) / far;
    for (const iris of irises) iris.style.transform = `translate(${x * by}px, ${y * by}px)`;
  });
}

show();
