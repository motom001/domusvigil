# MQTT and Home Assistant

**English** · [Deutsch](mqtt.de.md)

DomusVigil can give what it knows to MQTT: what is broken, how each service is, what has a newer version. Home Assistant or any other system that reads MQTT can then tell you about it. Everything goes through CustosHome; DomusVigil has no connection of its own to the broker.

![The page MQTT in the Workbench](images/mqtt-en.webp)

## Switch it on

1. In CustosHome add the package MQTT and [allow the key of DomusVigil to send](../deploy.md#allow-mqtt).
2. In DomusVigil open **Workbench → MQTT**, switch on **Send to MQTT** and save. The page says whether everything arrived.
3. If you use Home Assistant, also switch on **Announce in Home Assistant**. A device "DomusVigil" appears there by itself.
4. For messages on your phone take the [ready automations](../../README.md#messages-on-your-phone-with-home-assistant).

Every change goes out at once, and everything together every 5 minutes. If CustosHome does not answer, DomusVigil keeps trying and then sends how things are at that moment; nothing old is sent later.

## In Home Assistant

| Entity                                       | Shows                                                                                |
| -------------------------------------------- | ------------------------------------------------------------------------------------ |
| `sensor.domusvigil_auffaelligkeiten`         | number of open faults; the list is in the attribute `liste`                          |
| `sensor.domusvigil_updates`                  | number of newer versions, with the list                                              |
| `sensor.domusvigil_verlauf`                  | when the last fault ended, with the list of the last ones                            |
| `sensor.domusvigil_letzte_pruefung`          | when DomusVigil last checked                                                         |
| `binary_sensor.domusvigil_pruefung_veraltet` | on when the last check is too old or CustosHome does not answer                      |
| `binary_sensor.domusvigil_dienst_…`          | one for each service: on means broken, unknown means it cannot be told at the moment |

- **New services** come by themselves, services that are gone disappear.
- **If DomusVigil stays silent for 15 minutes,** all of it becomes unavailable.
- **Something you know about or have muted** is not a problem here. The attributes `bekannt` and `stumm` say so.
- **Switched off,** the device disappears. The values under `domusvigil/` go on.

## The values

They know nothing of Home Assistant. None is retained: when they stop, DomusVigil has stopped. Everybody who may read at your broker can read them; your notes are not among them.

| Topic                               | Content                                                           |
| ----------------------------------- | ----------------------------------------------------------------- |
| `domusvigil/status`                 | `online`                                                          |
| `domusvigil/pruefung`               | the last check: `zuletzt`, `veraltet`, `grund`, `takt_minuten`    |
| `domusvigil/auffaelligkeiten`       | number of open faults                                             |
| `domusvigil/auffaelligkeiten/liste` | the faults in `liste`; `bekannt` and `stumm` count those left out |
| `domusvigil/updates`                | number of newer versions                                          |
| `domusvigil/updates/liste`          | the newer versions in `liste`                                     |
| `domusvigil/verlauf`                | the last faults that ended in `liste`, newest first               |
| `domusvigil/dienste/<kennung>`      | one service                                                       |

A list holds at most 20 entries, `weitere` counts the rest. Times are in UTC.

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

### States of a service

| `zustand`        | Means                                                                                  |
| ---------------- | -------------------------------------------------------------------------------------- |
| `ok`             | in order                                                                               |
| `warnung`        | runs, but needs attention soon                                                         |
| `stoerung`       | broken                                                                                 |
| `folgestoerung`  | does not work because something else is broken; `ursache` names it                     |
| `unbekannt`      | cannot be checked at the moment                                                        |
| `veraltet`       | the last check is too old; `davor` is the last known state, `seit` the time it is from |
| `aus`            | off, and allowed to be                                                                 |
| `aktualisierung` | an update started in DomusVigil is running                                             |

`seit` says since when it has been so, `geprueft` when it was last seen, `grund` why. `in_pruefung` means that DomusVigil saw something that does not count yet.

### Fields of a fault

| Field                   | Content                                                                                                                                                                                                                                       |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `kennung`               | the id of this one fault, the same until it is over                                                                                                                                                                                           |
| `art`                   | `stoerung` (broken) or `warnung` (noticeable)                                                                                                                                                                                                 |
| `dienst`, `dienst_name` | the service                                                                                                                                                                                                                                   |
| `eintrag`, `grund`      | what it is about, and why                                                                                                                                                                                                                     |
| `seit`                  | since when                                                                                                                                                                                                                                    |
| `gemeldet`              | when it began to count, which is after three checks, or when its mute ended                                                                                                                                                                   |
| `link`                  | its page in DomusVigil, if `DOMUSVIGIL_PUBLIC_URL` is set                                                                                                                                                                                     |
| `bis`, `ausgang`        | only in `verlauf`: until when, and how it ended: `behoben` (fixed), `gebessert` (only noticeable now), `verschwunden` (no longer named), `nicht_ueberwacht` (not watched any more), `darf_aus_sein` (may be off), `bekannt` (marked as known) |

The id of a service stays when CustosHome gets a second connection of its kind or a container moves to another service. It is a new one when a compose project gets another name.

## Let another program read

**Workbench → Reading interface** creates a key with which another program may ask for the same things at any time. It can change nothing. There is one key; a new one replaces it.

For the assistant in CustosHome, install its package **DomusVigil** and enter the address of DomusVigil, without `/mcp`, and this key. Do not allow that package to the key DomusVigil itself uses in CustosHome.

| MCP tool at `/mcp` | Plain JSON              | Answers                                                   |
| ------------------ | ----------------------- | --------------------------------------------------------- |
| `list_open_faults` | `GET /rest/v1/faults`   | open faults, with your notes; `service` picks one service |
| `list_services`    | `GET /rest/v1/services` | the state of every service                                |
| `list_updates`     | `GET /rest/v1/updates`  | newer versions; `service`                                 |
| `list_history`     | `GET /rest/v1/history`  | faults that are over; `service`, and `days` back          |

```sh
curl -H "Authorization: Bearer $KEY" https://vigil.example.org/rest/v1/faults
```

Every answer also says when the home was last checked (`pruefung`).
