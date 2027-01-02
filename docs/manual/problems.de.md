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

## Jemand anderes hat DomusVigil eingerichtet

Ein frisches DomusVigil gehört dem, der es zuerst öffnet. Warst das nicht du und ist noch nichts eingestellt, fange neu an: Mit `docker compose down -v` löschst du den Container **und alle seine Daten**. Starte ihn wieder und öffne ihn gleich.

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

![Das Protokoll mit Anmeldungen, Abfragen und Suchen](images/log-de.webp)

- **Regelmäßige Abfragen ohne Neuigkeit** bekommen höchstens eine Zeile in der Stunde. Im Debug-Modus steht jede einzeln da.
- **Anmeldungen, Änderungen an Konten und alles, was jemand ändert,** stehen dort auch, mit dem Namen.
- **Wie weit es zurückreicht,** wählst du unter **Werkbank → Einstellungen → Protokollierung**. Anfangs liegt das Protokoll im Arbeitsspeicher, reicht 24 Stunden zurück und beginnt nach einem Neustart oder Update neu. Wähle **Auf dem Datenträger**, und es überlebt beides. Auch ein Log-Server kann jeden Eintrag bekommen.
- **Anmeldungen und Änderungen an Konten** bleiben außerdem dauerhaft im Prüfprotokoll, auf derselben Seite unter „Wer hat was getan“.

**Werkbank → Systemzustand** zeigt, wie viel DomusVigil zu tun hat und wie voll sein Ordner ist.

## DomusVigil eine Zeit lang sperren

Bevor du am Server arbeitest oder wenn du vermutest, dass jemand ein fremdes Konto nutzt, schalte den **Wartungsmodus** ein. Such in der Werkbank danach, in der Navigation steht er nicht. Alle außer denen, die verwalten, werden abgemeldet, sofort oder nach einer Ankündigung, und andere Programme bekommen keine Antwort. Dein Zuhause wird trotzdem weiter überwacht, und Nachrichten über MQTT gehen weiter hinaus.

## Einen Fehler melden

Über **Fehler melden** im Menü unter deinem Namen sagst du es denen, die DomusVigil bei dir verwalten; es kommt unter **Werkbank → Fehler** an. Nichts davon verlässt dein Zuhause.

Für das Projekt kopierst du unter **Werkbank → Versionen** die Angaben für den Support, unter **Werkbank → Protokoll** steht, was zuletzt geschah. Schreib damit ein [Issue auf GitHub](https://github.com/motom001/domusvigil/issues). Es ist öffentlich: Entferne vorher Adressen, Namen und Schlüssel. Eine Sicherheitslücke melde bitte [vertraulich](../../SECURITY.de.md).
