/**
 * The way out for what DomusVigil finds itself, and where its own Workbench is part of the way. Everything
 * else comes from the packages of CustosHome, which know their systems. `[words](monitoring)` in a step leads
 * to the entry under Monitoring.
 */
import type { Trouble } from "../../shared/watch.ts";
import type { Help, Item, Reason, Sensor } from "./home.ts";
import { OWN } from "./memory.ts";

interface Words {
  readonly name: string;
  readonly means: string;
  readonly steps: readonly string[];
}

const OWN_HELP: Readonly<Record<string, { readonly en: Words; readonly de: Words }>> = {
  [OWN.missing]: {
    en: {
      name: "No longer there",
      means: "It was there before, but the system does not name it any more.",
      steps: [
        "Did you remove or rename it? Then press “Forget”.",
        "If not, start or create it again, a container with its compose file.",
      ],
    },
    de: {
      name: "Nicht mehr da",
      means: "Bisher war es da, aber das System nennt es nicht mehr.",
      steps: [
        "Hast du es entfernt oder umbenannt? Dann drücke „Vergessen“.",
        "Wenn nicht, starte es oder lege es neu an, einen Container mit seiner Compose-Datei.",
      ],
    },
  },
  [OWN.notAnswered]: {
    en: {
      name: "Cannot be checked",
      means: "CustosHome got no answer from this system. It may still work.",
      steps: [
        "Open the system itself and see whether it works.",
        "Look at its connection in the Workbench of CustosHome.",
      ],
    },
    de: {
      name: "Lässt sich nicht prüfen",
      means:
        "CustosHome hat von diesem System keine Antwort bekommen. Vielleicht läuft es trotzdem.",
      steps: [
        "Öffne das System selbst und sieh nach, ob es funktioniert.",
        "Sieh dir in der Werkbank von CustosHome die Verbindung an.",
      ],
    },
  },
  [OWN.noView]: {
    en: {
      name: "Cannot be checked",
      means: "The system that knows about it cannot be read at the moment.",
      steps: ["Solve the problem of that system first; this one then comes back by itself."],
    },
    de: {
      name: "Lässt sich nicht prüfen",
      means: "Das System, das darüber Auskunft gibt, lässt sich gerade nicht lesen.",
      steps: ["Behebe zuerst dort die Störung. Dann kommt die Auskunft von selbst wieder."],
    },
  },
  [OWN.noSource]: {
    en: {
      name: "Connection is gone",
      means: "CustosHome does not name this connection any more, or DomusVigil may not read it.",
      steps: [
        "Look in CustosHome whether the connection still exists.",
        "Look under Rights there whether the API key of DomusVigil may read its service tools.",
        "Did you remove the connection? Then press “Forget”.",
      ],
    },
    de: {
      name: "Verbindung ist weg",
      means:
        "CustosHome nennt diese Verbindung nicht mehr, oder DomusVigil darf sie nicht mehr lesen.",
      steps: [
        "Sieh in CustosHome nach, ob es die Verbindung noch gibt.",
        "Prüfe dort unter Berechtigungen, ob der API-Schlüssel von DomusVigil die service-Werkzeuge lesen darf.",
        "Hast du die Verbindung entfernt? Dann drücke „Vergessen“.",
      ],
    },
  },
};

/** By package and reason: here the way leads through DomusVigil, which its package cannot know. */
const BETTER: typeof OWN_HELP = {
  "docker stopped": {
    en: {
      name: "Container does not run",
      means:
        "The container is stopped. Exit code 0 means that it ended by itself or was stopped, any other one an error.",
      steps: [
        "Did you stop it on purpose? Then [allow it to be off, or take it out of the monitoring](monitoring).",
        "If not, look for the last error in the log of the container.",
        "Start the container again.",
      ],
    },
    de: {
      name: "Container läuft nicht",
      means:
        "Der Container ist gestoppt. Exit-Code 0 heißt, er hat sich selbst beendet oder wurde gestoppt, jeder andere steht für einen Fehler.",
      steps: [
        "Hast du ihn mit Absicht gestoppt? Dann [erlaube ihm, aus zu sein, oder nimm ihn aus der Überwachung](monitoring).",
        "Wenn nicht, sieh im Log des Containers nach dem letzten Fehler.",
        "Starte den Container wieder.",
      ],
    },
  },
};

export const isGerman = (language: string) => language.toLowerCase().startsWith("de");

/** A reason with its help; without help the page says that there is none. */
export function troubleOf(
  reason: Reason,
  from: string,
  help: readonly Help[],
  language: string,
): Trouble {
  const german = isGerman(language);
  const own = OWN_HELP[reason.id] ?? BETTER[`${from} ${reason.id}`];
  const theirs = help.find((h) => h.package === from && h.reason === reason.id);
  const words = own ? own[german ? "de" : "en"] : german ? theirs?.de : theirs;
  return {
    reason: reason.id,
    ...(reason.detail ? { detail: reason.detail } : {}),
    ...(words
      ? {
          help: {
            name: words.name,
            means: words.means,
            steps: words.steps,
            ...(theirs?.link ? { link: theirs.link } : {}),
          },
        }
      : {}),
  };
}

/** What was looked at before an entry counts as in order: the other side of the reasons its package has. */
const FINE: Readonly<Record<string, readonly [en: string, de: string]>> = {
  container: [
    "The container runs. If it has a health check of its own, that reports no problem.",
    "Der Container läuft. Hat er eine eigene Gesundheitsprüfung, meldet sie kein Problem.",
  ],
  "docker:engine": ["Docker answers.", "Docker antwortet."],
  "fritzbox:box": [
    "The FRITZ!Box answers in the home network.",
    "Die FRITZ!Box antwortet im Heimnetz.",
  ],
  "fritzbox:internet": [
    "The line has a signal, and the box is connected to the internet.",
    "Die Leitung hat Signal, und die Box ist mit dem Internet verbunden.",
  ],
  "fritzbox:telephony": [
    "The internet phone numbers are registered at their provider.",
    "Die Internetrufnummern sind bei ihrem Anbieter angemeldet.",
  ],
  "omada:controller": ["The controller answers.", "Der Controller antwortet."],
  "omada:wan": [
    "The internet port has a signal, and the gateway reaches the internet over it.",
    "Der Internet-Port hat Signal, und das Gateway erreicht darüber das Internet.",
  ],
  "omada:device": [
    "The controller manages the device, is connected to it and hears from it regularly. An access point also has its way to the gateway.",
    "Das Gerät ist in den Controller eingebunden, mit ihm verbunden und meldet sich regelmäßig. Ein Access Point hat außerdem seinen Weg zum Gateway.",
  ],
  "home_assistant:core": [
    "Home Assistant runs, its integrations are loaded, and no serious repair is open.",
    "Home Assistant läuft, seine Integrationen sind geladen, und keine ernste Reparatur ist offen.",
  ],
  "adguard_home:server": [
    "AdGuard Home answers, its DNS server runs, and the protection is on.",
    "AdGuard Home antwortet, sein DNS-Server läuft, und der Schutz ist an.",
  ],
};

/** What GitHub reports under "Security and quality" beside the Dependabot alerts, by the end of the value's id. */
const SCANS: readonly (readonly [id: string, en: string, de: string])[] = [
  ["code_scanning", "code scanning findings", "Code-Scanning-Funde"],
  ["secret_scanning", "secret scanning alerts", "Secret-Scanning-Warnungen"],
];

/** Says what nobody looked at too, so a repository never seems safer than is known. */
function fineRepository({ id }: Item, values: readonly Sensor[], german: boolean): string {
  const said = SCANS.map(([scan, en, de]) => ({
    words: german ? de : en,
    value: values.find((v) => v.id === `${id}/${scan}`)?.value ?? null,
  }));
  const none = [
    german ? "Dependabot-Warnungen" : "Dependabot alerts",
    ...said.filter(({ value }) => value === 0).map(({ words }) => words),
  ];
  const unknown = said.filter(({ value }) => value === null).map(({ words }) => words);
  const or = new Intl.ListFormat(german ? "de" : "en", { type: "disjunction" });
  return [
    german
      ? `GitHub antwortet und meldet keine offenen ${or.format(none)}.`
      : `GitHub answers and reports no open ${or.format(none)}.`,
    ...(unknown.length
      ? [
          german
            ? `Nicht bekannt ist, ob es ${or.format(unknown)} gibt.`
            : `It is not known whether there are ${or.format(unknown)}.`,
        ]
      : []),
  ].join(" ");
}

/** `values` are those of the same connection. */
export function fineOf(item: Item, values: readonly Sensor[], language: string): string {
  const { id, kind, source } = item;
  if (source.package === "github" && kind === "repository")
    return fineRepository(item, values, isGerman(language));
  const words =
    FINE[kind === "container" ? kind : id] ??
    FINE[id.startsWith("omada:wan/") ? "omada:wan" : `${source.package}:${kind}`];
  if (words) return words[isGerman(language) ? 1 : 0];
  return isGerman(language)
    ? "CustosHome meldet dafür keine Störung."
    : "CustosHome reports no fault for it.";
}
