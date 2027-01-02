# DomusVigil

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/logo/logo-wordmark-dark.svg" />
  <img src="docs/logo/logo-wordmark.svg" alt="DomusVigil" height="64" />
</picture>

**English** · [Deutsch](README.de.md)

[![Release](https://img.shields.io/github/v/release/motom001/domusvigil?label=Release)](https://github.com/motom001/domusvigil/releases/latest)
[![Licence](https://img.shields.io/badge/Licence-Apache--2.0-blue)](LICENSE)
[![Support the project](https://img.shields.io/badge/Support-GitHub_Sponsors-ea4aaa?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/motom001)

DomusVigil watches over the technology of a home: is every service running, does it work properly, are there faults, is it up to date? It is meant for people who run their home network and services themselves, and it runs locally.

Pictures, manual and how to install it: **[website](https://motom001.github.io/domusvigil/en/)**. This page is the technical part.

**Status:** first version. The page **Status** shows every service of the home with its light, its version and what to do next; the Workbench chooses what is watched. DomusVigil reads everything through [CustosHome](https://github.com/motom001/custoshome) and changes something only when a person starts an update of a container or removes unused images. Through CustosHome it also gives faults and states to [MQTT](docs/manual/mqtt.md), if you switch that on. Until CustosHome is connected, it can show a made-up home.

![The dashboard with a made-up home](docs/screenshots/dashboard.png)

## Try it

```sh
npm install
npm run dev
```

The terminal shows the address. Open it and set the app up with a made-up account. The home it shows is made up. To start over, delete the folder `.data`.

## Run it

```sh
docker compose up -d
```

Open the address at once and set DomusVigil up: whoever opens it first becomes its admin. Then connect CustosHome in the Workbench. All steps, and how to run it safely: [Run DomusVigil with Docker](docs/deploy.md). Without Docker:

```sh
npm run build
npm start
```

Every setting is optional and comes from the environment, with `DOMUSVIGIL_` in front (`DOMUSVIGIL_PORT=8080 npm start`):

| Setting       | Default                 | What it is                                                                            |
| ------------- | ----------------------- | ------------------------------------------------------------------------------------- |
| `PORT`        | `3000`                  | The port                                                                              |
| `DATA_DIR`    | `.data`                 | Database and server key; back up both together                                        |
| `PUBLIC_URL`  | `http://localhost:PORT` | The address people use, such as your reverse proxy                                    |
| `LOG_LEVEL`   | `info`                  | How much the log tells, until an admin chooses it under Logging; `debug` for 24 hours |
| `TRUST_PROXY` | `auto`                  | Whose `X-Forwarded-For` counts                                                        |
| `DEMO`        | off                     | `1` shows a made-up home until CustosHome is connected                                |

## Messages on your phone with Home Assistant

DomusVigil sends no messages itself. It gives faults, states and updates to MQTT, and [announces them in Home Assistant](docs/manual/mqtt.md); automations there write to your phone. These three are ready to use: replace `notify.mobile_app_phone` with your own phone and put them into `automations.yaml`. Each new and each fixed fault brings one message, also when it happened while Home Assistant was restarting.

```yaml
- alias: "DomusVigil: new fault"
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
              title: "New fault: {{ repeat.item.dienst_name }}"
              message: "{{ repeat.item.eintrag }}: {{ repeat.item.grund }}"
              data:
                url: "{{ repeat.item.link | default('') }}"
                clickAction: "{{ repeat.item.link | default('') }}"

- alias: "DomusVigil: fault fixed"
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
              title: "Fixed: {{ repeat.item.dienst_name }}"
              message: "{{ repeat.item.eintrag }}: {{ repeat.item.grund }}"

- alias: "DomusVigil: silent"
  triggers:
    - trigger: state
      entity_id: sensor.domusvigil_auffaelligkeiten
      to: unavailable
  conditions: "{{ trigger.from_state is not none and trigger.from_state.state | is_number }}"
  actions:
    - action: notify.mobile_app_phone
      data:
        title: "DomusVigil is silent"
        message: "Nothing has come from DomusVigil for 15 minutes. Check DomusVigil, CustosHome and the MQTT broker."
```

The last one also comes when Home Assistant loses the broker. Only broken things bring a message; to hear about noticeable ones too, put `true` in place of `one.art == 'stoerung'`.

## Where is what

| Folder    | Content                                                                                     |
| --------- | ------------------------------------------------------------------------------------------- |
| `shared/` | Name, areas, texts in English and German, what the page and the server tell each other      |
| `server/` | Accounts and Workbench, put together in `app.ts`; the watching in `watch/`                  |
| `src/`    | The page in the browser                                                                     |
| `public/` | The logo and its pictures                                                                   |
| `docs/`   | [Manual](docs/manual/README.md), [Running it](docs/deploy.md), [Personas](docs/personas.md) |
| `site/`   | [The website](site/README.md) with the manual                                               |

## Licence

[Apache-2.0](LICENSE)
