# DomusVigil

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/logo/logo-wordmark-dark.svg" />
  <img src="docs/logo/logo-wordmark.svg" alt="DomusVigil" height="64" />
</picture>

[English](README.md) · **Deutsch**

[![Release](https://img.shields.io/github/v/release/motom001/domusvigil?label=Release)](https://github.com/motom001/domusvigil/releases/latest)
[![Lizenz](https://img.shields.io/badge/Lizenz-Apache--2.0-blue)](LICENSE)
[![Projekt unterstützen](https://img.shields.io/badge/Unterst%C3%BCtzen-GitHub_Sponsors-ea4aaa?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/motom001)

DomusVigil wacht über die Technik eines Zuhauses: Läuft jeder Dienst, funktioniert er richtig, gibt es Störungen, ist er aktuell? Es ist für Menschen gedacht, die ihr Heimnetz und ihre Dienste selbst betreiben, und läuft lokal.

Bilder, Handbuch und wie du es installierst: **[Webseite](https://motom001.github.io/domusvigil/)**. Diese Seite ist der technische Teil.

**Stand:** erste Fassung. Die Seite **Lage** zeigt jeden Dienst des Zuhauses mit seiner Ampel, seiner Version und dem nächsten Schritt; in der Werkbank steht, was überwacht wird. DomusVigil liest alles über [CustosHome](https://github.com/motom001/custoshome) und ändert nur etwas, wenn ein Mensch das Update eines Containers startet oder ungenutzte Images löscht. Über CustosHome gibt es Störungen und Zustände auch an [MQTT](docs/manual/mqtt.de.md), wenn du das einschaltest. Bis CustosHome verbunden ist, kann es ein ausgedachtes Zuhause zeigen.

![Das Dashboard mit einem ausgedachten Zuhause](docs/screenshots/dashboard-de.png)

## Ausprobieren

```sh
npm install
npm run dev
```

Im Terminal steht die Adresse. Öffne sie und richte die App mit einem ausgedachten Konto ein. Das gezeigte Zuhause ist ausgedacht. Um neu anzufangen, lösche den Ordner `.data`.

## Betreiben

```sh
docker compose up -d
```

Öffne die Adresse gleich danach und richte DomusVigil ein: Wer es zuerst öffnet, wird Admin. Danach verbindest du CustosHome in der Werkbank. Alle Schritte und der sichere Betrieb: [DomusVigil mit Docker betreiben](docs/deploy.de.md). Ohne Docker:

```sh
npm run build
npm start
```

Jede Einstellung ist freiwillig und kommt aus der Umgebung, mit `DOMUSVIGIL_` davor (`DOMUSVIGIL_PORT=8080 npm start`):

| Einstellung   | Vorgabe                 | Was es ist                                                                                           |
| ------------- | ----------------------- | ---------------------------------------------------------------------------------------------------- |
| `PORT`        | `3000`                  | Der Port                                                                                             |
| `DATA_DIR`    | `.data`                 | Datenbank und Server-Schlüssel; beide zusammen sichern                                               |
| `PUBLIC_URL`  | `http://localhost:PORT` | Die Adresse für die Menschen, etwa die deines Reverse Proxy                                          |
| `LOG_LEVEL`   | `info`                  | Wie viel das Protokoll erzählt, bis ein Admin es unter Protokollierung wählt; `debug` für 24 Stunden |
| `TRUST_PROXY` | `auto`                  | Wessen `X-Forwarded-For` zählt                                                                       |
| `DEMO`        | aus                     | `1` zeigt ein ausgedachtes Zuhause, bis CustosHome verbunden ist                                     |

## Nachrichten aufs Handy mit Home Assistant

DomusVigil schickt selbst keine Nachrichten. Es gibt Störungen, Zustände und Updates an MQTT und [meldet sie in Home Assistant an](docs/manual/mqtt.de.md); Automationen dort schreiben dir aufs Handy. Diese drei sind fertig: Ersetze `notify.mobile_app_phone` durch dein eigenes Handy und füge sie in `automations.yaml` ein. Jede neue und jede behobene Störung bringt eine Nachricht, auch wenn sie während eines Neustarts von Home Assistant geschah.

```yaml
- alias: "DomusVigil: neue Störung"
  mode: queued
  triggers:
    - trigger: state
      entity_id: sensor.domusvigil_auffaelligkeiten
  variables:
    new: >
      {% set old = (trigger.from_state.attributes if trigger.from_state else {}).get('liste') %}
      {% set last = this.attributes.last_triggered or now() - timedelta(hours=1) %}
      {% set from = (['1970-01-01T00:00:00Z'] + old | map(attribute='gemeldet') | list) | max | as_datetime
          if old is not none else last %}
      {% set found = namespace(list=[]) %}
      {% for one in (trigger.to_state.attributes if trigger.to_state else {}).get('liste', []) %}
        {% if one.art == 'stoerung' and as_datetime(one.gemeldet) > from %}
          {% set found.list = found.list + [one] %}
        {% endif %}
      {% endfor %}
      {{ found.list }}
  conditions: "{{ new | count > 0 }}"
  actions:
    - repeat:
        for_each: "{{ new }}"
        sequence:
          - action: notify.mobile_app_phone
            data:
              title: "Neue Störung: {{ repeat.item.dienst_name }}"
              message: "{{ repeat.item.eintrag }}: {{ repeat.item.grund }}"
              data:
                url: "{{ repeat.item.link | default('') }}"
                clickAction: "{{ repeat.item.link | default('') }}"

- alias: "DomusVigil: Störung behoben"
  mode: queued
  triggers:
    - trigger: state
      entity_id: sensor.domusvigil_verlauf
  variables:
    new: >
      {% set old = (trigger.from_state.attributes if trigger.from_state else {}).get('liste') %}
      {% set last = this.attributes.last_triggered or now() - timedelta(hours=1) %}
      {% set from = (['1970-01-01T00:00:00Z'] + old | map(attribute='gemeldet') | list) | max | as_datetime
          if old is not none else last %}
      {% set found = namespace(list=[]) %}
      {% for one in (trigger.to_state.attributes if trigger.to_state else {}).get('liste', []) %}
        {% if one.art == 'stoerung' and one.ausgang in ['behoben', 'gebessert'] and as_datetime(one.gemeldet) > from %}
          {% set found.list = found.list + [one] %}
        {% endif %}
      {% endfor %}
      {{ found.list }}
  conditions: "{{ new | count > 0 }}"
  actions:
    - repeat:
        for_each: "{{ new }}"
        sequence:
          - action: notify.mobile_app_phone
            data:
              title: "Behoben: {{ repeat.item.dienst_name }}"
              message: "{{ repeat.item.eintrag }}: {{ repeat.item.grund }}"

- alias: "DomusVigil: still"
  triggers:
    - trigger: state
      entity_id: sensor.domusvigil_auffaelligkeiten
      to: unavailable
  conditions: "{{ trigger.from_state is not none and trigger.from_state.state | is_number }}"
  actions:
    - action: notify.mobile_app_phone
      data:
        title: "DomusVigil meldet sich nicht"
        message: "Seit 15 Minuten kommt nichts von DomusVigil. Prüfe DomusVigil, CustosHome und den MQTT-Broker."
```

Die letzte kommt auch, wenn Home Assistant den Broker verliert. Nur Gestörtes bringt eine Nachricht; möchtest du auch von Auffälligem hören, setze statt `one.art == 'stoerung'` das Wort `true` ein.

## Was ist wo

| Ordner    | Inhalt                                                                                                |
| --------- | ----------------------------------------------------------------------------------------------------- |
| `shared/` | Name, Bereiche, Texte auf Deutsch und Englisch, was Seite und Server austauschen                      |
| `server/` | Konten und Werkbank, zusammengesetzt in `app.ts`; die Überwachung in `watch/`                         |
| `src/`    | Die Seite im Browser                                                                                  |
| `public/` | Das Logo und seine Bilder                                                                             |
| `docs/`   | [Handbuch](docs/manual/README.de.md), [Betreiben](docs/deploy.de.md), [Personas](docs/personas.de.md) |
| `site/`   | [Die Webseite](site/README.de.md) mit dem Handbuch                                                    |

## Lizenz

[Apache-2.0](LICENSE)
