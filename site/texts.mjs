/** The words of the start page and of the frame around the manual, always in both languages. */
const custoshome = "https://github.com/motom001/custoshome";

export const texts = {
  de: {
    description:
      "DomusVigil wacht über Internet, Server und Smart Home bei dir zu Hause: was läuft, was gestört ist, was veraltet ist und was du tun kannst.",
    skip: "Zum Inhalt",
    nav: { start: "Start", manual: "Handbuch", github: "GitHub" },
    language: "Sprache",
    question: "Ist zu Hause alles in Ordnung?",
    lead: "DomusVigil wacht über Internet, Server und Smart Home bei dir zu Hause. Es antwortet in einem Satz und sagt zu jeder Störung, was du tun kannst.",
    tryButton: "Ausprobieren",
    manualButton: "Handbuch lesen",
    house:
      "Ein Haus mit dem Gesicht einer Eule und sechs Zimmern: FRITZ!Box, Omada, Home Assistant, Jellyfin, NAS und GitHub",
    play: "Stell etwas an und schau, was die Eule sagt:",
    played: "Ein ausgedachtes Zuhause, mit den Sätzen der App.",
    faults: {
      internet: {
        name: "Internet weg",
        title: "FRITZ!Box: keine Verbindung ins Internet",
        step: "GitHub ist deshalb nur unbekannt. Gemeldet wird allein die Ursache.",
      },
      omada: {
        name: "Container gestoppt",
        title: "Omada: Container läuft nicht",
        step: "Nächster Schritt: Im Log des Containers nach dem letzten Fehler sehen.",
      },
      storage: {
        name: "Speicher fast voll",
        title: "NAS: Speicher zu 91 % belegt",
        step: "Nächster Schritt: Den markierten Wert im System selbst ansehen.",
      },
      version: {
        name: "Neue Version",
        title: "Eine neue Version für Jellyfin",
        step: "Die laufende funktioniert weiter. Die Ampel bleibt grün.",
      },
      custoshome: {
        name: "Verbindung weg",
        title: "CustosHome antwortet nicht",
        step: "Die Dienste zu Hause können trotzdem laufen. DomusVigil rät nicht.",
      },
    },
    lookTitle: "Ein Blick am Morgen genügt",
    look: "Oben der Satz, darunter vier Zahlen, dann die offenen Sachen mit ihrem nächsten Schritt. Am Handy genauso wie am Rechner.",
    lookAlt: "Das Dashboard von DomusVigil mit einem ausgedachten Zuhause",
    phoneAlt: "Dasselbe Dashboard am Handy",
    lightsTitle: "Du siehst der Eule an, wie es steht",
    lights: {
      good: "Nichts zu tun. Die Eule döst.",
      warn: "Läuft noch, braucht aber bald Aufmerksamkeit.",
      bad: "Etwas funktioniert nicht. Jetzt handeln.",
      muted: "Lässt sich gerade nicht prüfen. Dann steht das auch so da.",
    },
    calmTitle: "Wachsam, aber keine Nervensäge",
    calm: [
      [
        "Eine Ursache statt zehn Alarme",
        "Steht der Container still, ist nur er gestört. Was von ihm abhängt, verweist auf ihn.",
      ],
      [
        "Erst dreimal hinsehen",
        "Eine Störung zählt, wenn drei Prüfungen nacheinander sie sehen. Ein Neustart weckt niemanden.",
      ],
      [
        "Immer ein nächster Schritt",
        "Was bedeutet das, was kannst du tun, und wo? Dazu deine Notiz, was beim letzten Mal geholfen hat.",
      ],
      [
        "Aus ist nicht kaputt",
        "Manches läuft nur nachts. Einmal „Darf aus sein“ ankreuzen, und es bleibt grün.",
      ],
    ],
    faultAlt: "Eine Störung mit ihrer Bedeutung, den Schritten und den Knöpfen zum Stummschalten",
    wayTitle: "DomusVigil schaut hin und ändert nur etwas, wenn du es startest",
    way: [
      ["Deine Systeme", "Docker, FRITZ!Box, Omada, Home Assistant, AdGuard Home und GitHub"],
      [
        "CustosHome",
        `Verwaltet die Zugänge und zeigt DomusVigil nur, was du erlaubst. <a href="${custoshome}">Mehr über CustosHome</a>`,
      ],
      [
        "DomusVigil",
        "Fragt alle fünf Minuten nach, vergleicht und merkt sich, seit wann etwas gestört ist",
      ],
      ["Du und die anderen im Haus", "Lesen die Lage im Browser, jeder mit eigenem Konto"],
    ],
    wayNote:
      "Auf Knopfdruck aktualisiert DomusVigil einen Container oder löscht Images, die keiner nutzt, wenn CustosHome es erlaubt. Alles läuft bei dir, ohne Cloud. Ins Internet geht DomusVigil nur, um nach neuen Versionen zu fragen, wann du willst, und das lässt sich abschalten.",
    startTitle: "Schau dir ein kaputtes Zuhause an, ohne deins kaputt zu machen",
    start:
      "Ein Befehl startet DomusVigil mit einem ausgedachten Zuhause. Das Passwort steht danach im Terminal, die Seite unter <code>http://localhost:3000</code>.",
    startLinks: ["Schritt für Schritt mit Rundgang", "Auf dem eigenen Server betreiben"],
    code: "Befehl",
    stateTitle: "Noch jung",
    state:
      "DomusVigil gibt es seit Ende 2026, und es wächst noch. Sich selbst, CustosHome und deinen Reverse Proxy aktualisiert es nicht. Nachrichten aufs Handy kommen über MQTT und Home Assistant.",
    manual: "Handbuch",
    pages: "Seiten des Handbuchs",
    onPage: "Auf dieser Seite",
    before: "Zurück",
    after: "Weiter",
    edit: "Diese Seite auf GitHub verbessern",
    footer: {
      line: "Die Eule, die auf dein Zuhause aufpasst.",
      project: "Projekt",
      source: "Quellcode",
      changes: "Änderungen",
      issues: "Fehler melden",
      family: "Verwandte Projekte",
      legal: "Rechtliches",
      notice: ["Impressum", "https://basis-app.de/impressum.html"],
      privacy: ["Datenschutz", "https://basis-app.de/datenschutz.html"],
      licence: "Lizenz: Apache-2.0",
    },
    lost: [
      "Hier ist es dunkel",
      "Diese Seite gibt es nicht. Selbst die Eule sieht nichts.",
      "Zur Startseite",
    ],
  },
  en: {
    description:
      "DomusVigil watches over the internet, servers and smart home at your place: what runs, what is broken, what is out of date and what you can do.",
    skip: "To the content",
    nav: { start: "Home", manual: "Manual", github: "GitHub" },
    language: "Language",
    question: "Is everything all right at home?",
    lead: "DomusVigil watches over the internet, servers and smart home at your place. It answers in one sentence and tells you what you can do about every fault.",
    tryButton: "Try it",
    manualButton: "Read the manual",
    house:
      "A house with the face of an owl and six rooms: FRITZ!Box, Omada, Home Assistant, Jellyfin, NAS and GitHub",
    play: "Cause some trouble and see what the owl says:",
    played: "A made-up home, with the sentences of the app.",
    faults: {
      internet: {
        name: "Internet down",
        title: "FRITZ!Box: no connection to the internet",
        step: "GitHub is therefore only unknown. The cause alone is reported.",
      },
      omada: {
        name: "Container stopped",
        title: "Omada: container does not run",
        step: "Next step: Look for the last error in the log of the container.",
      },
      storage: {
        name: "Storage nearly full",
        title: "NAS: 91 % of the storage used",
        step: "Next step: Look at the marked value in the system itself.",
      },
      version: {
        name: "New version",
        title: "One new version for Jellyfin",
        step: "The running one goes on working. The light stays green.",
      },
      custoshome: {
        name: "Connection lost",
        title: "CustosHome does not answer",
        step: "The services at home may still run. DomusVigil does not guess.",
      },
    },
    lookTitle: "One look in the morning is enough",
    look: "The sentence on top, four numbers below, then the open matters with their next step. On a phone just as on a computer.",
    lookAlt: "The dashboard of DomusVigil with a made-up home",
    phoneAlt: "The same dashboard on a phone",
    lightsTitle: "The owl's eyes tell you how things are",
    lights: {
      good: "Nothing to do. The owl dozes.",
      warn: "Still works, but needs attention soon.",
      bad: "Something does not work. Act now.",
      muted: "Cannot be checked at the moment. Then that is what it says.",
    },
    calmTitle: "Watchful, but not a nuisance",
    calm: [
      [
        "One cause instead of ten alarms",
        "When the container stands still, only it is broken. What depends on it points to it.",
      ],
      [
        "Look three times first",
        "A fault counts once three checks in a row see it. A restart wakes nobody.",
      ],
      [
        "Always a next step",
        "What does it mean, what can you do, and where? Plus your note on what helped last time.",
      ],
      [
        "Off is not broken",
        "Some things run only at night. Tick “May be off” once, and they stay green.",
      ],
    ],
    faultAlt: "A fault with its meaning, the steps and the buttons to mute it",
    wayTitle: "DomusVigil looks, and changes something only when you start it",
    way: [
      ["Your systems", "Docker, FRITZ!Box, Omada, Home Assistant, AdGuard Home and GitHub"],
      [
        "CustosHome",
        `Looks after the access and shows DomusVigil only what you allow. <a href="${custoshome}">More about CustosHome</a>`,
      ],
      [
        "DomusVigil",
        "Asks every five minutes, compares, and remembers since when something is broken",
      ],
      [
        "You and the others at home",
        "Read the status in the browser, each with an account of their own",
      ],
    ],
    wayNote:
      "At the press of a button DomusVigil updates a container or removes images nobody uses, if CustosHome allows it. Everything runs at your place, without a cloud. DomusVigil goes to the internet only to ask for new versions, when you want, and you can switch that off.",
    startTitle: "See a broken home without breaking yours",
    start:
      "One command starts DomusVigil with a made-up home. The password then stands in the terminal, the page at <code>http://localhost:3000</code>.",
    startLinks: ["Step by step, with a tour", "Run it on your own server"],
    code: "Command",
    stateTitle: "Still young",
    state:
      "DomusVigil has been around since the end of 2026 and is still growing. It does not update itself, CustosHome or your reverse proxy. Messages reach your phone through MQTT and Home Assistant.",
    manual: "Manual",
    pages: "Pages of the manual",
    onPage: "On this page",
    before: "Back",
    after: "Next",
    edit: "Improve this page on GitHub",
    footer: {
      line: "The owl that looks after your home.",
      project: "Project",
      source: "Source code",
      changes: "Changes",
      issues: "Report a bug",
      family: "Related projects",
      legal: "Legal",
      notice: ["Legal notice", "https://basis-app.de/en/legal-notice.html"],
      privacy: ["Privacy", "https://basis-app.de/en/privacy.html"],
      licence: "Licence: Apache-2.0",
    },
    lost: [
      "It is dark here",
      "This page does not exist. Even the owl sees nothing.",
      "To the start page",
    ],
  },
};
