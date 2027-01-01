# Die Lage lesen

[English](status.md) · **Deutsch**

Die Lage öffnet mit dem **Dashboard**. Von oben nach unten wird es genauer; meistens reicht der erste Satz.

![Das Dashboard](images/dashboard-de.webp)

1. **Der Satz** sagt, ob alles funktioniert, und nennt die betroffenen Dienste.
2. **Die vier Zahlen** zählen, was gestört, auffällig, in Ordnung und neu ist. Ein Klick auf Gestört, Auffällig oder Neue Versionen zeigt die Einträge dahinter.
3. **„Was zu tun ist“** listet jede offene Sache mit ihrem nächsten Schritt, das Dringendste zuerst.

Unter dem Satz steht, **von wann der Stand ist**: die letzte Statusabfrage und die letzte Versionsprüfung, jeweils mit Datum und Uhrzeit. Mit **Status jetzt abfragen** und **Versionen jetzt prüfen** holst du beides sofort neu. Die Namen davor führen zu den Einstellungen, wie oft DomusVigil das von selbst tut. Dasselbe steht in der Werkbank unter **Übersicht**. Knöpfe und Links sehen nur Konten, die verwalten dürfen.

Bei der Versionsprüfung zählt die älteste Antwort: Fragt DomusVigil nach einem Fehler ein einzelnes Image noch einmal, macht das den übrigen Stand nicht neuer.

## Die Ampel

| Farbe | Wort       | Heißt                                                           |
| ----- | ---------- | --------------------------------------------------------------- |
| Rot   | gestört    | Etwas funktioniert nicht, jetzt handeln                         |
| Gelb  | auffällig  | Läuft noch, braucht bald Aufmerksamkeit                         |
| Grün  | in Ordnung | Nichts zu tun                                                   |
| Grau  | unbekannt  | Lässt sich gerade nicht prüfen, oder du hast es stummgeschaltet |

**Neue Versionen** sind blau und ändern die Ampel nicht. Sonst wäre sie fast immer gelb, und niemand sähe mehr hin.

## Dienste statt Container

Links steht jeder Dienst einmal, geordnet nach Gruppen wie Netzwerk, Smart Home oder Medien. Klappst du ihn auf, siehst du seine Teile: die Anwendung, ihren Container und, wenn es etwas Neueres gibt, die Version. Messwerte stehen bei dem Teil, zu dem sie gehören, etwa Rufnummern und Mobilteile bei der Telefonie. Zugeklappt zeigt er den schlechtesten Zustand seiner Teile, damit nichts verborgen bleibt.

Die Seite eines Teils, der in Ordnung ist, sagt, was dafür geprüft wurde, und zeigt seine Version und seine Messwerte.

Über den Gruppen stehen **Gestört**, **Auffällig** und **Neue Versionen** mit ihrer Anzahl. Das Suchfeld darüber findet einen Dienst beim Namen.

## Offen und erledigt

Unter **Gestört** und **Auffällig** wechselst du zwischen **Offen** und **Erledigt**. Die Zahlen links und auf dem Dashboard zählen nur, was offen ist. Eine Störung, die vorbei ist, wandert von selbst zu Erledigt, ebenso alles, was du als [bekannt](faults.de.md#ein-bekanntes-problem-ausblenden) markierst. Dort liest du weiterhin, was es war, von wann bis wann es dauerte, wie es endete und deine Notizen. Hast du ihre Seite in dem Moment offen, bleibt sie stehen und sagt, dass es vorbei ist.

Als erledigt gilt sie auch, wenn der Eintrag nicht mehr genannt wird, wenn du ihn nicht mehr überwachst oder wenn du erlaubst, dass er aus ist. Solange CustosHome einen Eintrag nicht prüfen kann, ist seine Störung nicht erledigt. Die letzten 100 bleiben erhalten.

## Warum nicht jede Kleinigkeit rot wird

- **Dreimal hinsehen.** Eine Störung zählt erst, wenn drei Prüfungen nacheinander sie gesehen haben. Bis dahin steht am Eintrag „wird geprüft“. Ein Neustart löst so keinen Alarm aus. Damit es trotzdem schnell geht, sieht DomusVigil dann schon nach einer Minute wieder nach.
- **Das Ende zählt sofort.** Läuft etwas wieder, wird es bei der nächsten Prüfung grün.
- **Nur die Ursache ist rot.** Ist der Container des Omada-Controllers gestoppt, ist der Controller selbst nicht auch noch gestört, sondern unbekannt, mit einem Link zur Ursache.

## Am Handy

Das Dashboard passt sich an. Über **‹ Alle Dienste** kommst du zur Navigation.
