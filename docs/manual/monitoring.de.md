# Einstellen, was überwacht wird

[English](monitoring.md) · **Deutsch**

Alles, was CustosHome meldet, wird von selbst überwacht, auch Neues. Unter **Werkbank → Überwachung** passt du es an dein Zuhause an. Links wählst du das System, rechts legst du fest, was gilt, und speicherst unten.

![Die Überwachung von Docker](images/monitoring-de.webp)

## Was ein System prüft

Oben bei jedem System steht, was DomusVigil dort prüft und wozu. **Was es melden kann** zählt die möglichen Störungen auf. In der Tabelle ist **Jetzt** das letzte Ergebnis jedes Eintrags. **Gehört zu** ist der Dienst, unter dem der Eintrag in der Lage steht.

Antwortet ein System nicht, liefert es auch keine Messwerte. Die Seite sagt das dann und nennt den Grund.

## Ein Container darf aus sein

Manche Container laufen nur nachts oder nur bei Bedarf. Schalte **Darf aus sein** ein. Ist er gestoppt, bleibt er grün, mit dem Hinweis „aus, so gewollt“. Ist er aus einem anderen Grund gestört, erfährst du es trotzdem. Bei einem gestoppten Container führt der erste Schritt unter „Was du tun kannst“ direkt hierher, in seine Zeile.

## Etwas nicht überwachen

Schalte **Überwachen** aus. Der Eintrag verschwindet aus der Lage. Ein ganzes System schaltest du mit **Dieses System überwachen** ab.

## Einen Eintrag zum richtigen Dienst stellen

DomusVigil ordnet Container von selbst zu, nach ihrem Image und ihrem Compose-Projekt. Eine App, die es nicht kennt, heißt wie ihr Image; bei der Suche nach neueren Versionen fragt es die Registry einmal, wie man den Namen schreibt. Eine Datenbank bleibt bei der App ihres Projekts, solange es nur eine gibt. Passt das nicht, wähle unter **Gehört zu** einen anderen Dienst oder **Ein eigener Dienst**.

Apps der Familie, etwa DomusVigil selbst, sagen in den [Etiketten ihres Containers](https://github.com/motom001/basis-app/blob/main/docs/guides/container-labels.de.md), wer sie sind. Eine neue steht von selbst mit ihrem Namen unter **Eigene Apps**. Dafür braucht es das Docker-Paket in CustosHome ab Version 0.12.0; ohne Etiketten bleibt alles wie oben beschrieben. Zwei Installationen einer solchen App, zum Beispiel ein Test neben der echten, sind zwei Dienste mit ihrem Compose-Projekt hinter dem Namen. Zu welcher davon eine Verbindung von CustosHome gehört, wählst du unter **Gehört zu**. Für einen eigenen Namen setz in der Compose-Datei das Etikett `org.opencontainers.image.title`.

Eine Verbindung, die CustosHome nicht mehr nennt, weil du sie entfernt oder das Leserecht entzogen hast, verschwindet nach drei Prüfungen. Kommt sie zurück, sind auch ihre Notizen wieder da.

Bei zwei Verbindungen derselben Art, etwa einem alten und einem neuen Home Assistant, kommt ein Container zu der, die du noch überwachst. Kann DomusVigil das nicht entscheiden, fragt dich die Seite des Containers. Notizen und Markierungen bleiben beim Zusammenlegen erhalten.

## Grenzen für Messwerte

Hat ein System Messwerte, etwa belegten Speicher, stehen sie direkt unter dem Eintrag, zu dem sie gehören. **Normal ab** und **Normal bis** legen fest, wann ein Wert auffällig wird, in der Einheit neben dem Feld. Ein leeres Feld übernimmt die übliche Grenze, die grau darin steht. Bei einer Dauer, etwa der Laufzeit, sind es Stunden. Deine Grenzen stehen auch in der Lage, beim Messwert unter **Normal**.

Bei einem Messwert, der nur ja oder nein sein kann, wählst du stattdessen bei **Normal ist**, welcher Zustand richtig ist. Soll etwas dauerhaft aus bleiben, wähle **Nein**. Sobald es an ist, meldet DomusVigil es.

## Direkt ins System springen

Der Pfeil ↗ neben dem Namen eines Messwerts führt direkt dorthin, hier und auf seiner Seite, und an einem Eintrag steht **In … öffnen**. Die Adresse dafür nennt CustosHome. Kennt es sie nicht, oder öffnest du das System im Browser unter einer anderen, trage sie ganz unten bei **Adresse im Browser** ein, etwa `https://homeassistant.example.org`. Deine Angabe gilt zuerst. Ohne Adresse gibt es keine Links, die Überwachung läuft trotzdem.

- **Home Assistant:** „Nicht erreichbare Geräte“ zählt Geräte, bei denen alles fehlt. Welche das sind, steht in der Lage beim Messwert, jedes mit einem Link auf seine Seite. Das braucht in CustosHome das Home-Assistant-Paket ab 0.9.0. „Nicht erreichbare Entitäten“ öffnet die Liste der Entitäten, gefiltert auf „nicht verfügbar“. Das sind keine Geräte: Ein Gerät hat meist mehrere Entitäten, und oft fehlt nur eine davon. In der Liste stehen mehr Zeilen, als DomusVigil zeigt, weil CustosHome nur einen Teil der Entitäten zählt. Updates, Reparaturen und Integrationen öffnen ihre eigene Seite. Integrationen, die nicht laden, sind dort markiert; einen Filter dafür hat Home Assistant nicht.
- **GitHub:** Die Links gehen ohne Adresse, deshalb fehlt das Feld dort. Sie führen zu den Dependabot-Warnungen, Code-Scanning-Funden, Pull Requests und Issues des Repositorys. Für Code-Scanning-Funde braucht CustosHome das GitHub-Paket ab 0.7.0, für Secret-Scanning-Warnungen und gemeldete Schwachstellen ab 0.8.0. Für Secret-Scanning-Warnungen braucht der Token außerdem das Recht „Secret scanning alerts: read“. Fehlt Code Scanning oder Secret Scanning, steht auf der Seite des Repositorys, dass darüber nichts bekannt ist.
- **Andere Systeme** öffnen ihre Startseite.

## Wie oft DomusVigil nachsieht

Unter **Werkbank → Einstellungen → Statusabfrage** stellst du ein, wie oft DomusVigil bei CustosHome nach dem Zustand deines Zuhauses fragt: von jeder Minute bis einmal am Tag. Üblich sind alle 5 Minuten. Jede Statusabfrage schreibt eine Zeile ins Protokoll von CustosHome.

Zwischen zwei Abfragen merkt DomusVigil nichts. Fragst du nur einmal am Tag, kann eine Störung also bis zu 24 Stunden unbemerkt bleiben. Fällt etwas Neues auf, sieht es unabhängig davon nach einer Minute wieder nach. Auch jede geplante Versionsprüfung beginnt mit einer Statusabfrage.

## Wann DomusVigil nach neueren Versionen sucht

Unter **Werkbank → Einstellungen → Versionsprüfung** legst du fest, ob DomusVigil im Internet nach neueren Versionen sucht, und wann: alle 6 oder 12 Stunden, täglich, wöchentlich oder nur von Hand. Die Uhrzeit gilt in der Zeitzone, die darunter steht. Ein neues oder aktualisiertes Image wird mit der nächsten Statusabfrage nachgesehen, und nach einem Fehler fragt DomusVigil mit der ersten Statusabfrage nach einer Stunde wieder; bei „nur von Hand“ geschieht beides nicht.

**Jetzt suchen** fragt alles auf einmal ab. Das aufklappbare Protokoll zeigt schon währenddessen, welche Adresse gefragt wird, was sie antwortet und was herauskam. Es bleibt bis zur nächsten Suche oder bis zu einem Neustart von DomusVigil stehen.

**Wer gefragt wird** hat eine Zeile für jede Adresse, etwa `ghcr.io`. Schon zugeklappt siehst du, wie viele Einträge dort abgefragt werden, wann zuletzt, und ob etwas neuer oder fehlgeschlagen ist. Aufgeklappt steht bei jedem Eintrag, wonach und wofür gefragt wird und was herauskam, und darunter jede Adresse, die DomusVigil dafür beim letzten Mal abgerufen hat.

Antwortet ein Server nicht oder meldet er eine kurze Störung (502, 503 oder 504), versucht DomusVigil es bis zu dreimal, nach 2 und nach weiteren 8 Sekunden; das Protokoll zeigt jeden Versuch. Scheitert auch der dritte, fragt es diesen Server für den Rest der Suche nur noch einmal je Frage, bis er wieder antwortet. Ist eine Abfragegrenze erreicht, wiederholt es nichts, um sie nicht noch weiter zu belasten.

GitHub beantwortet ohne Konto nur 60 Abfragen in der Stunde. Ist die Grenze erreicht, steht das am Eintrag, und DomusVigil versucht es später noch einmal. Was es vorher herausgefunden hat, bleibt so lange stehen.
