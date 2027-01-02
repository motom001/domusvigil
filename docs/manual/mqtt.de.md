# MQTT und Home Assistant

[English](mqtt.md) · **Deutsch**

DomusVigil kann weitergeben, was es weiß: was gestört ist, wie es jedem Dienst geht, wovon es eine neuere Version gibt. Home Assistant oder jedes andere System, das MQTT liest, kann dir dann Bescheid geben. Alles läuft über CustosHome; eine eigene Verbindung zum Broker hat DomusVigil nicht.

![Die Seite MQTT in der Werkbank](images/mqtt-de.webp)

## Einschalten

1. Füge in CustosHome das Paket MQTT hinzu und [erlaube dem Schlüssel von DomusVigil das Senden](../deploy.de.md#mqtt-erlauben).
2. Öffne in DomusVigil **Werkbank → MQTT**, schalte **An MQTT senden** ein und speichere. Die Seite sagt, ob alles angekommen ist.
3. Nutzt du Home Assistant, schalte auch **In Home Assistant anmelden** ein. Dort erscheint von selbst ein Gerät „DomusVigil“.
4. Für Nachrichten aufs Handy nimm die [fertigen Automationen](../../README.de.md#nachrichten-aufs-handy-mit-home-assistant).

Jede Änderung geht sofort hinaus, und alles zusammen alle 5 Minuten. Antwortet CustosHome nicht, versucht DomusVigil es weiter und sendet dann, wie es in dem Moment steht; Altes wird nicht nachgereicht.

## In Home Assistant

| Entität                                      | Zeigt                                                                                       |
| -------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `sensor.domusvigil_auffaelligkeiten`         | Anzahl der offenen Auffälligkeiten; die Liste steht im Attribut `liste`                     |
| `sensor.domusvigil_updates`                  | Anzahl der neueren Versionen, mit der Liste                                                 |
| `sensor.domusvigil_verlauf`                  | wann die letzte Störung endete, mit der Liste der letzten                                   |
| `sensor.domusvigil_letzte_pruefung`          | wann DomusVigil zuletzt geprüft hat                                                         |
| `binary_sensor.domusvigil_pruefung_veraltet` | an, wenn die letzte Prüfung zu alt ist oder CustosHome nicht antwortet                      |
| `binary_sensor.domusvigil_dienst_…`          | einer für jeden Dienst: an heißt gestört, unbekannt heißt, es lässt sich gerade nicht sagen |

- **Neue Dienste** kommen von selbst dazu, weggefallene verschwinden.
- **Meldet sich DomusVigil 15 Minuten lang nicht,** steht alles auf „nicht verfügbar“.
- **Was du als bekannt markiert oder stummgeschaltet hast,** gilt hier nicht als Problem. Die Attribute `bekannt` und `stumm` sagen es.
- **Schaltest du es aus,** verschwindet das Gerät. Die Werte unter `domusvigil/` laufen weiter.

## Die Werte

Sie wissen nichts von Home Assistant. Keiner bleibt im Broker liegen: Kommen sie nicht mehr, steht DomusVigil. Jeder, der bei deinem Broker lesen darf, kann sie lesen; deine Notizen sind nicht dabei.

| Topic                               | Inhalt                                                                         |
| ----------------------------------- | ------------------------------------------------------------------------------ |
| `domusvigil/status`                 | `online`                                                                       |
| `domusvigil/pruefung`               | die letzte Prüfung: `zuletzt`, `veraltet`, `grund`, `takt_minuten`             |
| `domusvigil/auffaelligkeiten`       | Anzahl der offenen Auffälligkeiten                                             |
| `domusvigil/auffaelligkeiten/liste` | die Auffälligkeiten in `liste`; `bekannt` und `stumm` zählen die weggelassenen |
| `domusvigil/updates`                | Anzahl der neueren Versionen                                                   |
| `domusvigil/updates/liste`          | die neueren Versionen in `liste`                                               |
| `domusvigil/verlauf`                | die zuletzt beendeten Auffälligkeiten in `liste`, die neueste zuerst           |
| `domusvigil/dienste/<kennung>`      | ein Dienst                                                                     |

Eine Liste hat höchstens 20 Einträge, `weitere` zählt den Rest. Zeiten stehen in UTC.

```json
{
  "kennung": "fritzbox",
  "name": "FRITZ!Box",
  "gruppe": "network",
  "zustand": "ok",
  "seit": "2026-01-10T08:00:00.000Z",
  "geprueft": "2026-01-10T12:00:00.000Z",
  "auffaellig": false,
  "bekannt": false,
  "stumm": false,
  "in_pruefung": false,
  "auffaelligkeiten": 0,
  "updates": 0
}
```

### Zustände eines Dienstes

| `zustand`        | Heißt                                                                                                |
| ---------------- | ---------------------------------------------------------------------------------------------------- |
| `ok`             | in Ordnung                                                                                           |
| `warnung`        | läuft, braucht aber bald Aufmerksamkeit                                                              |
| `stoerung`       | gestört                                                                                              |
| `folgestoerung`  | geht nicht, weil etwas anderes gestört ist; `ursache` nennt es                                       |
| `unbekannt`      | lässt sich gerade nicht prüfen                                                                       |
| `veraltet`       | die letzte Prüfung ist zu alt; `davor` ist der letzte bekannte Zustand, `seit` sagt, von wann er ist |
| `aus`            | aus, und das darf so sein                                                                            |
| `aktualisierung` | ein in DomusVigil gestartetes Update läuft                                                           |

`seit` sagt, seit wann es so ist, `geprueft`, wann es zuletzt gesehen wurde, `grund`, warum. `in_pruefung` heißt: DomusVigil hat etwas gesehen, das noch nicht zählt.

### Felder einer Auffälligkeit

| Feld                    | Inhalt                                                                                                                                                                                                      |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `kennung`               | die Kennung dieser einen Störung, gleich bis zu ihrem Ende                                                                                                                                                  |
| `art`                   | `stoerung` (gestört) oder `warnung` (auffällig)                                                                                                                                                             |
| `dienst`, `dienst_name` | der Dienst                                                                                                                                                                                                  |
| `eintrag`, `grund`      | worum es geht, und warum                                                                                                                                                                                    |
| `seit`                  | seit wann                                                                                                                                                                                                   |
| `gemeldet`              | seit wann es zählt, also nach drei Prüfungen, oder wann die Stummschaltung endete                                                                                                                           |
| `link`                  | die Seite dazu in DomusVigil, wenn `DOMUSVIGIL_PUBLIC_URL` gesetzt ist                                                                                                                                      |
| `bis`, `ausgang`        | nur im `verlauf`: bis wann, und wie es endete: `behoben`, `gebessert` (nur noch auffällig), `verschwunden` (wird nicht mehr genannt), `nicht_ueberwacht`, `darf_aus_sein`, `bekannt` (als bekannt markiert) |

Die Kennung eines Dienstes bleibt, wenn CustosHome eine zweite Verbindung derselben Art bekommt oder ein Container zu einem anderen Dienst wandert. Sie ist neu, wenn ein Compose-Projekt einen anderen Namen bekommt.

## Ein anderes Programm lesen lassen

**Werkbank → Lesende Schnittstelle** erstellt einen Schlüssel, mit dem ein anderes Programm jederzeit dasselbe abfragen darf. Ändern kann es nichts. Es gibt einen Schlüssel; ein neuer ersetzt ihn.

Für den Assistenten in CustosHome installierst du dort das Paket **DomusVigil** und trägst die Adresse von DomusVigil, ohne `/mcp`, und diesen Schlüssel ein. Erlaube dieses Paket nicht dem Schlüssel, den DomusVigil selbst in CustosHome benutzt.

| MCP-Werkzeug unter `/mcp` | Einfaches JSON          | Antwortet mit                                                             |
| ------------------------- | ----------------------- | ------------------------------------------------------------------------- |
| `list_open_faults`        | `GET /rest/v1/faults`   | offenen Auffälligkeiten, mit deinen Notizen; `service` wählt einen Dienst |
| `list_services`           | `GET /rest/v1/services` | dem Zustand jedes Dienstes                                                |
| `list_updates`            | `GET /rest/v1/updates`  | neueren Versionen; `service`                                              |
| `list_history`            | `GET /rest/v1/history`  | beendeten Auffälligkeiten; `service`, und `days` zurück                   |

```sh
curl -H "Authorization: Bearer $KEY" https://vigil.example.org/rest/v1/faults
```

Jede Antwort sagt auch, wann zuletzt geprüft wurde (`pruefung`).
