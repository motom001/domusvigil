# Arbeitsregeln für DomusVigil

[English](AGENTS.md) · **Deutsch**

Hier gelten die [Regeln der Familie](https://github.com/motom001/basis-app/blob/main/AGENTS.de.md): Sprache, Commits und Pull Requests, Issues, persönliche Daten, CI, Betrieb. Diese Datei ergänzt nur, was für DomusVigil besonders ist.

- **Was jede App hat,** bleibt: der Arbeitsbereich neben der Werkbank (nenne ihn, wie es passt, mindestens zwei Spalten), Mein Konto als Fenster, Bild oder Initialen beim Namen, die Suche über die Werkbank, Passkeys, die Kachel „Version“, die zu den Versionen führt ([Regeln](https://github.com/motom001/basis-app/blob/main/AGENTS.de.md#was-jede-app-hat)).
- **Personas:** [docs/personas.de.md](docs/personas.de.md). Jedes Issue nennt eine.
- **Prüfen vor einem Pull Request:** `npm run check`.
- **Einstellungen** aus der Umgebung beginnen mit `DOMUSVIGIL_`; keine ist nötig (`server/settings.ts`).
- **Versionen** zählen wie in den [Regeln](https://github.com/motom001/basis-app/blob/main/AGENTS.de.md#releases), durch den wöchentlichen Release-PR (`.github/workflows/release.yml`); niemand erhöht sie von Hand. Ein anderer Weg ist in Ordnung: Beschreibe ihn hier.
- **Der Anmeldeschutz steht unter „Einstellungen“,** nicht neben „Benutzer“: Wer das Zuhause betreibt, sucht ihn bei den anderen Einstellungen, und „Benutzer“ bleibt eine Liste von Menschen. Der Inhalt ist der der Familie (`shared/areas.ts`).
- **Die lesende Schnittstelle hat einen eigenen Schlüssel,** außerhalb von Konten und Rechten: Er gehört keiner Person, öffnet vier Fragen und sonst nichts, und jedes Werkzeug liest nur. CustosHome fragt damit für das ganze Zuhause, deshalb darf er nicht mit dem Konto eines Menschen enden. Gespeichert ist nur sein Hash (`server/reader.ts`).
- **Der Wartungsmodus hält die Überwachung nicht an:** Eine Störung bliebe in der Zeit unbemerkt, und Home Assistant würde melden, dass DomusVigil schweigt.
- **Was mehr als eine App braucht,** kommt als Paket in basis-app, nicht in dieses Repository.
