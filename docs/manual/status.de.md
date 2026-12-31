# Die Lage lesen

[English](status.md) · **Deutsch**

Die Lage öffnet mit dem **Dashboard**. Von oben nach unten wird es genauer; meistens reicht der erste Satz.

![Das Dashboard](images/dashboard-de.webp)

1. **Der Satz** sagt, ob alles funktioniert, und nennt die betroffenen Dienste.
2. **Die vier Zahlen** zählen, was gestört, auffällig, in Ordnung und neu ist. Ein Klick auf Gestört, Auffällig oder Neue Versionen zeigt die Einträge dahinter.
3. **„Was zu tun ist“** listet jede offene Sache mit ihrem nächsten Schritt, das Dringendste zuerst.

„Zuletzt geprüft“ verrät, wie frisch das alles ist.

## Die Ampel

| Farbe | Wort       | Heißt                                                           |
| ----- | ---------- | --------------------------------------------------------------- |
| Rot   | gestört    | Etwas funktioniert nicht, jetzt handeln                         |
| Gelb  | auffällig  | Läuft noch, braucht bald Aufmerksamkeit                         |
| Grün  | in Ordnung | Nichts zu tun                                                   |
| Grau  | unbekannt  | Lässt sich gerade nicht prüfen, oder du hast es stummgeschaltet |

**Neue Versionen** sind blau und ändern die Ampel nicht. Sonst wäre sie fast immer gelb, und niemand sähe mehr hin.

## Dienste statt Container

Links steht jeder Dienst einmal, geordnet nach Gruppen wie Netzwerk, Smart Home oder Medien. Klappst du ihn auf, siehst du seine Teile: die Anwendung, ihren Container, die Version und Messwerte. Zugeklappt zeigt er den schlechtesten Zustand seiner Teile, damit nichts verborgen bleibt.

Über den Gruppen stehen **Gestört**, **Auffällig** und **Neue Versionen** mit ihrer Anzahl. Das Suchfeld darüber findet einen Dienst beim Namen.

## Warum nicht jede Kleinigkeit rot wird

- **Dreimal hinsehen.** Eine Störung zählt erst, wenn drei Prüfungen nacheinander sie gesehen haben. Bis dahin steht am Eintrag „wird geprüft“. Ein Neustart löst so keinen Alarm aus. Damit es trotzdem schnell geht, sieht DomusVigil dann schon nach einer Minute wieder nach.
- **Das Ende zählt sofort.** Läuft etwas wieder, wird es bei der nächsten Prüfung grün.
- **Nur die Ursache ist rot.** Ist der Container des Omada-Controllers gestoppt, ist der Controller selbst nicht auch noch gestört, sondern unbekannt, mit einem Link zur Ursache.

## Am Handy

Das Dashboard passt sich an. Über **‹ Alle Dienste** kommst du zur Navigation.
