# Wenn DomusVigil selbst nicht mitspielt

[English](problems.md) · **Deutsch**

## „DomusVigil sieht gerade nicht, wie es zu Hause steht“

Die Verbindung zu CustosHome klappt nicht. Deine Dienste können trotzdem laufen. Der Hinweis darunter nennt den Grund:

| Hinweis                                                    | Was hilft                                                                                             |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| CustosHome antwortet nicht                                 | Prüfe, ob CustosHome läuft und vom Server von DomusVigil aus erreichbar ist                           |
| CustosHome lehnt den API-Schlüssel ab                      | Lege in CustosHome einen neuen Schlüssel an und trage ihn unter **Werkbank → CustosHome** ein         |
| CustosHome bietet die service-Werkzeuge nicht an           | Aktualisiere CustosHome und seine Pakete und erlaube dem Schlüssel die Werkzeuge der Gruppe `service` |
| CustosHome antwortet so, dass DomusVigil es nicht versteht | Prüfe die Adresse: Führt sie wirklich zu CustosHome?                                                  |

**Jetzt prüfen** unter **Werkbank → CustosHome** versucht es sofort noch einmal. Unter den Knöpfen steht Schritt für Schritt, was DomusVigil gerade abfragt, was zurückkam und welches System nicht geantwortet hat.

## Ich sehe ein Zuhause, das nicht meins ist

Dann ist `DOMUSVIGIL_DEMO` eingeschaltet und CustosHome noch nicht verbunden. Sobald die Verbindung gespeichert ist, zeigt DomusVigil dein eigenes.

## Ein Eintrag lässt sich nicht prüfen

„Unbekannt“ heißt: Von diesem System kam keine Antwort. Öffne es selbst und sieh nach. Läuft es, liegt es meist an seiner Verbindung in CustosHome.

## Etwas ist kaputt, aber die Lage ist grün

- **Gerade erst passiert?** Eine Störung zählt nach drei Prüfungen. „Zuletzt geprüft“ zeigt, wann die letzte war.
- **Wird es überwacht?** Sieh unter **Werkbank → Überwachung** nach, ob es dort ausgeschaltet oder „Darf aus sein“ gesetzt ist.
- **Kennt CustosHome es?** DomusVigil sieht nur, was CustosHome ihm zeigt.

## Bei MQTT kommt nichts an

**Werkbank → MQTT** nennt den Grund, und **Jetzt senden** versucht es sofort noch einmal. DomusVigil versucht es auch von selbst weiter und sendet dann, wie es in dem Moment steht.

| Hinweis                                                         | Was hilft                                                                                            |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| CustosHome bietet das Werkzeug `mqtt.messages.publish` nicht an | Füge in CustosHome das Paket MQTT hinzu und erlaube dem Schlüssel das Werkzeug für dessen Verbindung |
| CustosHome würde dich bei jeder Nachricht fragen                | Stelle das Werkzeug für den Schlüssel von DomusVigil und für „Rolle: Person“ auf „ohne Nachfrage“    |
| Der Schlüssel darf mehrere MQTT-Verbindungen nutzen             | Erlaube ihm genau eine                                                                               |
| Es kommt nicht alles an                                         | Der Hinweis nennt Topic und Grund. Prüfe, wohin die Verbindung schreiben darf                        |

## Ich habe das erste Passwort verpasst

Es steht im Log des ersten Starts:

```sh
docker compose logs domusvigil
```

Ist das Log weg und noch nichts eingerichtet, fange neu an: Mit `docker compose down -v` löschst du den Container **und alle seine Daten**, der nächste Start legt ein neues Konto an.

## Kein Admin kann sich mehr anmelden

Passwort vergessen, Handy weg, Passkey passt nicht mehr: Wer an den Server kommt, auf dem DomusVigil läuft, öffnet den Zugang wieder. Setze die E-Mail-Adresse deines Admin-Kontos ein:

```sh
owner=$(docker compose exec -T domusvigil stat -c %u:%g /data)
docker compose exec --user "$owner" domusvigil sh -c 'echo "EMERGENCY_ACCESS admin@example.org" > /data/RESCUE'
# eine halbe Minute später steht der Link in der Datei
docker compose exec --user "$owner" domusvigil cat /data/RESCUE
```

Öffne den Link und lege ein neues Passwort fest. Er gilt 15 Minuten und einmal. Alle Anmeldungen dieses Kontos enden, sein zweiter Faktor und seine Passkeys sind entfernt; was vorgeschrieben ist, richtest du danach neu ein. Ohne E-Mail-Adresse hinter dem Wort entsteht ein neuer Admin.

Liegt `/data` in einem Ordner deines Servers, kannst du die Datei `RESCUE` auch direkt dort anlegen und lesen.

## Was DomusVigil getan hat

Unter **Werkbank → Protokoll** steht, was geschah und wer es ausgelöst hat: jede Abfrage von Hand, jede Suche nach neuen Versionen, jede Änderung an einem Eintrag, jeder Schritt eines Updates und jede geänderte Einstellung. Die Zeilen sind englisch.

- **Regelmäßige Abfragen ohne Neuigkeit** bekommen höchstens eine Zeile in der Stunde. Im Debug-Modus steht jede einzeln da.
- **Nach einem Neustart**, auch nach einem Update von DomusVigil, beginnt die Seite neu. Sie reicht höchstens 24 Stunden zurück. Ältere Zeilen zeigt `docker compose logs domusvigil`, solange es den Container gibt.
- **Anmeldungen und Änderungen an Konten** stehen dauerhaft im Prüfprotokoll, auf derselben Seite unter „Wer hat was getan“.

## Einen Fehler melden

Unter **Werkbank → Versionen** kopierst du die Angaben für den Support, unter **Werkbank → Protokoll** steht, was zuletzt geschah. Schreib damit ein [Issue auf GitHub](https://github.com/motom001/domusvigil/issues). Es ist öffentlich: Entferne vorher Adressen, Namen und Schlüssel. Eine Sicherheitslücke melde bitte [vertraulich](../../SECURITY.de.md).
