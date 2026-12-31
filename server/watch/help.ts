/**
 * The way out for what DomusVigil finds itself. Everything else comes from the packages of CustosHome,
 * which know their systems.
 */
import type { Trouble } from "../../shared/watch.ts";
import type { Help, Reason } from "./home.ts";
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
