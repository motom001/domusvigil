/**
 * The announcement in Home Assistant: one device "DomusVigil" over MQTT discovery
 * (https://www.home-assistant.io/docs/mqtt/discovery/). It only points at the neutral values. Pure.
 */
import { createHash } from "node:crypto";
import { EXPIRE_MINUTES } from "../../shared/mqtt.ts";
import { isGerman } from "./help.ts";
import { type Message, ROOT, type Report } from "./report.ts";

export const CONFIG_TOPIC = "homeassistant/device/domusvigil/config";

/** What was announced the last time. */
export interface Announced {
  /** The platform of each part: one that goes has to be named once more with it. */
  readonly parts: Readonly<Record<string, string>>;
  readonly print: string;
}

const NAMES = {
  en: {
    faults: "Open faults",
    updates: "Updates",
    checked: "Last check",
    stale: "Check overdue",
    ended: "Last fault that ended",
  },
  de: {
    faults: "Auffälligkeiten",
    updates: "Updates",
    checked: "Letzte Prüfung",
    stale: "Prüfung veraltet",
    ended: "Zuletzt beendete Störung",
  },
} as const;

/** Nobody can tell whether it is broken, so Home Assistant shows "unknown". */
const UNSURE = "['unbekannt', 'veraltet', 'folgestoerung', 'aktualisierung']";
const IS_BROKEN = `{% if value_json.zustand in ${UNSURE} %}None{% elif value_json.zustand == 'stoerung' and value_json.auffaellig %}ON{% else %}OFF{% endif %}`;
/** The time of the last check moves every few minutes; as an attribute it would fill the history. */
const WITHOUT_TIME = `{{ dict(value_json.items() | rejectattr(0, 'eq', 'geprueft' if value_json.zustand not in ['unbekannt', 'veraltet'] else '')) | tojson }}`;

/** The message that announces the device, or null when Home Assistant knows all of it already. */
export function announce(
  report: Report,
  before: Announced | null,
  about: { readonly version: string; readonly language: string; readonly address?: string },
): { readonly message: Message; readonly announced: Announced; readonly isNew: boolean } {
  const names = NAMES[isGerman(about.language) ? "de" : "en"];
  const part = (platform: "sensor" | "binary_sensor", id: string, name: string, more: object) =>
    [
      id,
      {
        p: platform,
        name,
        unique_id: `domusvigil_${id}`,
        default_entity_id: `${platform}.domusvigil_${id}`,
        expire_after: EXPIRE_MINUTES * 60,
        ...more,
      },
    ] as const;
  const counted = (id: string, name: string, icon: string) =>
    part("sensor", id, name, {
      state_topic: `${ROOT}/${id}`,
      json_attributes_topic: `${ROOT}/${id}/liste`,
      state_class: "measurement",
      icon,
    });
  const parts = Object.fromEntries([
    counted("auffaelligkeiten", names.faults, "mdi:alert-circle-outline"),
    counted("updates", names.updates, "mdi:package-up"),
    part("sensor", "letzte_pruefung", names.checked, {
      state_topic: `${ROOT}/pruefung`,
      value_template: "{{ value_json.zuletzt }}",
      device_class: "timestamp",
      entity_category: "diagnostic",
    }),
    part("binary_sensor", "pruefung_veraltet", names.stale, {
      state_topic: `${ROOT}/pruefung`,
      value_template: "{{ 'ON' if value_json.veraltet else 'OFF' }}",
      json_attributes_topic: `${ROOT}/pruefung`,
      json_attributes_template:
        "{{ {'grund': value_json.grund | default(none), 'takt_minuten': value_json.takt_minuten} | tojson }}",
      device_class: "problem",
      entity_category: "diagnostic",
    }),
    part("sensor", "verlauf", names.ended, {
      state_topic: `${ROOT}/verlauf`,
      value_template: "{{ value_json.liste[0].gemeldet if value_json.liste else none }}",
      json_attributes_topic: `${ROOT}/verlauf`,
      device_class: "timestamp",
    }),
    ...report.dienste.map(({ kennung, name }) =>
      part("binary_sensor", `dienst_${kennung}`, name, {
        state_topic: `${ROOT}/dienste/${kennung}`,
        value_template: IS_BROKEN,
        json_attributes_topic: `${ROOT}/dienste/${kennung}`,
        json_attributes_template: WITHOUT_TIME,
        device_class: "problem",
      }),
    ),
  ]);
  const gone = Object.entries(before?.parts ?? {}).filter(([id]) => !(id in parts));
  const payload = JSON.stringify({
    dev: {
      ids: ["domusvigil"],
      name: "DomusVigil",
      sw: about.version,
      ...(about.address ? { cu: about.address } : {}),
    },
    o: { name: "DomusVigil", sw: about.version, url: "https://github.com/motom001/domusvigil" },
    // A part with nothing but its platform is taken away.
    cmps: { ...parts, ...Object.fromEntries(gone.map(([id, p]) => [id, { p }])) },
  });
  const print = createHash("sha256").update(payload).digest("hex");
  return {
    message: { topic: CONFIG_TOPIC, payload, retain: true, qos: 1 },
    announced: {
      parts: Object.fromEntries(Object.entries(parts).map(([id, { p }]) => [id, p])),
      print,
    },
    isNew: before?.print !== print,
  };
}

/** Takes the device away again. */
export const FAREWELL: Message = { topic: CONFIG_TOPIC, payload: "", retain: true, qos: 1 };
