# Personas

[English](personas.md) · **Deutsch**

Jedes Issue und jede Funktion von DomusVigil geht von einer dieser Personas aus: Wer braucht es, in welcher Lage? Sie sind ausgedacht; Ähnlichkeiten mit echten Menschen sind Zufall. Jede Persona hat ein Label `persona:<schlüssel>` (`.github/labels.yml`) und einen Eintrag in den Issue-Formularen (`.github/ISSUE_TEMPLATE/`).

Sam, Lea, den KI-Assistenten und Dana gibt es auch in [CustosHome](https://github.com/motom001/custoshome/blob/main/docs/personas.de.md). Hier steht, was sie von DomusVigil brauchen. Sam ist die Hauptperson: Widersprechen sich Wünsche, gehen Sams vor.

## Üblicher Gebrauch

Wie viel DomusVigil überwacht und wer es nutzt, damit alle für dieselbe Größe bauen und prüfen. Auch im großen Fall antwortet es auf einem gewöhnlichen Heimserver in etwa einer Sekunde.

|                                                          | Gewöhnlich | Groß |
| -------------------------------------------------------- | ---------- | ---- |
| Einträge, die CustosHome nennt (Container, Geräte, Apps) | 40         | 250  |
| Werte mit Grenze oder normalem Zustand                   | 60         | 600  |
| Personen mit Konto                                       | 3          | 8    |
| Gleichzeitig geöffnet                                    | 2          | 5    |

## Sam, betreibt das Zuhause · `persona:sam`

Sam betreut nebenbei einen kleinen Server mit Containern, das Netzwerk und Home Assistant, dazu ein paar selbst entwickelte Apps. Sam öffnet DomusVigil, wenn etwas nicht zu stimmen scheint, und ab und zu, um zu sehen, was veraltet ist. Sam ist Admin und wählt in der Werkbank aus, was überwacht wird.

- **Will** von einer Störung erfahren, bevor jemand fragt, und sehen, für welche Dienste es eine neuere Version gibt.
- **Braucht** eine Meldung mit der Ursache statt zehn mit den Folgen, zu jeder Meldung den nächsten Schritt und einen Weg zu sagen, was mit Absicht aus ist. Updates starten nur, wenn Sam den Knopf drückt.
- **Sorgt sich** um Fehlalarme, bis man Meldungen ignoriert, und um ein weiteres System mit Vollzugriff auf das Zuhause.
- **In Sams Worten:** „Weck mich nur, wenn ich wirklich etwas tun muss.“

## Lea, wohnt auch dort · `persona:lea`

Das WLAN hängt oder das Licht reagiert nicht, und Sam ist nicht da. Lea schaut am Handy in DomusVigil nach. Sie hat ein eigenes Konto, das den Arbeitsbereich „Lage“ zeigt, aber nicht die Werkbank.

- **Will** in einem Satz wissen, ob es am Zuhause liegt und ob Sam es schon weiß.
- **Braucht** einfache Worte und Schritte, für die man die Technik nicht kennen muss.
- **Sorgt sich** um technische Begriffe und darum, etwas kaputt zu machen.
- **In Leas Worten:** „Liegt es am Internet oder an meinem Handy?“

## Der KI-Assistent · `persona:assistant`

Sam ist unterwegs und fragt einen Assistenten wie Claude: „Ist zu Hause alles in Ordnung?“ Der Assistent erreicht das Zuhause über CustosHome und antwortet für die Person, die fragt.

- **Will** eine fertige Antwort über das ganze Zuhause statt vieler Einzelabfragen.
- **Braucht** Zustände mit Grund und Zeitpunkt und ein klares „unbekannt“ für alles, was sich nicht prüfen ließ.
- **Sorgt sich** um veraltete Daten, die wie aktuelle aussehen.
- **In den Worten des Assistenten:** „Sag mir, wann du zuletzt nachgesehen hast, damit ich nicht zu viel verspreche.“

## Dana, entwickelt die App · `persona:dana`

Dana baut und pflegt DomusVigil auf den Paketen von [basis-app](https://github.com/motom001/basis-app). Was ein System über sich weiß, kommt aus den Paketen von CustosHome; eigene hat DomusVigil nicht.

- **Will** an dem arbeiten, was DomusVigil besonders macht, nicht an Anmeldung und Einstellungen.
- **Braucht** schnelle Prüfungen, kleine Pull Requests und ein ausgedachtes Zuhause zum Testen, mit Störungen.
- **Sorgt sich** um Prüfungen, die bei jeder Textänderung brechen, und um echte Namen oder Adressen im öffentlichen Repository.
- **In Danas Worten:** „Ich will ein kaputtes Zuhause sehen, ohne meins kaputt zu machen.“
