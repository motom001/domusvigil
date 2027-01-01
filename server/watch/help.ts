/**
 * The way out for what DomusVigil finds itself. Everything else comes from the packages of CustosHome,
 * which know their systems.
 */
import type { Trouble } from "../../shared/watch.ts";
import type { Help, Item, Reason } from "./home.ts";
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
        "If you removed or renamed it, press “Forget”.",
        "Otherwise start or create it again, for a container with its compose file.",
      ],
    },
    de: {
      name: "Nicht mehr da",
      means: "Bisher war es da, aber das System nennt es nicht mehr.",
      steps: [
        "Hast du es entfernt oder umbenannt, drücke „Vergessen“.",
        "Sonst starte es oder lege es neu an, einen Container mit seiner Compose-Datei.",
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
        "Das System selbst öffnen und sehen, ob es funktioniert.",
        "In der Werkbank von CustosHome die Verbindung ansehen.",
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
      steps: ["Zuerst dort die Störung beheben, dann kommt die Auskunft von selbst wieder."],
    },
  },
  [OWN.noSource]: {
    en: {
      name: "Connection is gone",
      means: "CustosHome does not name this connection any more, or DomusVigil may not read it.",
      steps: [
        "Look in CustosHome whether the connection still exists.",
        "Look under Rights there whether the API key of DomusVigil may read its service tools.",
        "If you removed the connection, press “Forget”.",
      ],
    },
    de: {
      name: "Verbindung ist weg",
      means:
        "CustosHome nennt diese Verbindung nicht mehr, oder DomusVigil darf sie nicht mehr lesen.",
      steps: [
        "In CustosHome nachsehen, ob es die Verbindung noch gibt.",
        "Dort unter Berechtigungen prüfen, ob der API-Schlüssel von DomusVigil die service-Werkzeuge lesen darf.",
        "Hast du die Verbindung entfernt, drücke „Vergessen“.",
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
  const own = OWN_HELP[reason.id];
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
  "github:repository": [
    "GitHub answers, and no Dependabot alert is open.",
    "GitHub antwortet, und keine Dependabot-Warnung ist offen.",
  ],
};

export function fineOf({ id, kind, source }: Item, language: string): string {
  const words =
    FINE[kind === "container" ? kind : id] ??
    FINE[id.startsWith("omada:wan/") ? "omada:wan" : `${source.package}:${kind}`];
  if (words) return words[isGerman(language) ? 1 : 0];
  return isGerman(language)
    ? "CustosHome meldet dafür keine Störung."
    : "CustosHome reports no fault for it.";
}
