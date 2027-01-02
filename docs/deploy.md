# Run DomusVigil with Docker

**English** · [Deutsch](deploy.de.md)

DomusVigil runs as one container. It needs no Docker socket and no access to your systems: everything it knows about your home it asks [CustosHome](https://github.com/motom001/custoshome) for. Your reverse proxy (Nginx Proxy Manager, Caddy, Traefik …) gives it an https address.

## Steps

1. Copy [`docker-compose.yml`](../docker-compose.yml) to your server and enter your own address as `DOMUSVIGIL_PUBLIC_URL`.
2. Point a host name of your reverse proxy at `127.0.0.1:3000` of that server, with https. If your reverse proxy runs in a container of its own or on another machine, it cannot reach that address: put both into one Docker network, or change the line under `ports`.
3. Start it:

   ```sh
   docker compose up -d
   ```

4. Open your address **at once** and set DomusVigil up: language, your name, e-mail address and a password. Whoever opens a fresh DomusVigil first becomes its admin; after that the setup is closed for good.
5. Add a passkey under **My account**.

![The setup assistant of a fresh DomusVigil](manual/images/setup-en.webp)

## Connect CustosHome

1. Update CustosHome and its packages, so that they know the tools of the group `service`.
2. In CustosHome open **My account** and create an API key for DomusVigil.
3. In the Workbench of CustosHome allow this key, under its rights, only the tools of the group `service`. They only read. For updates see [Allow updates](#allow-updates).
4. In DomusVigil open **Workbench → CustosHome**, enter the address and the key, and save. **Check now** shows step by step whether the connection works.

After the first check everything CustosHome reports is watched. Under **Workbench → Monitoring** you leave out what does not matter, mark what may be off, and put an entry with another service.

A fault counts only after three checks in a row have seen it, so that a restart does not raise an alarm. The end of a fault counts at once.

### Allow updates

Without this step DomusVigil only reads. If you want to [update containers](manual/versions.md#install-an-update) from it, allow its key more, in the Workbench of CustosHome. The key needs the level **write**, and each changing tool is opened in its own row:

| Tool                                                                                             | For what                                                         |
| ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| `docker.updates.list`                                                                            | see how far a step is                                            |
| `docker.images.pull`                                                                             | load the new version                                             |
| `docker.containers.replace`, `docker.containers.restore`, `docker.containers.forget`             | change over, bring the old container back, remove it             |
| `docker.projects.list`, and `files.read` and `files.edit` of the storage with your compose files | only for fixed versions: change them in the compose file as well |

The Docker package locks the four changing tools until **each one is allowed in its own row**, in the column of the key; allowing the package or a group does not open them. The table may show them in green all the same, because that is the general right of the key. Then take the right away in the row of the tool and allow it again. If one is still locked, the update stops at that step and names it.

If a step is set to ask, DomusVigil hands in all of them as **one plan** before it begins, and you say yes once. The request names the service and the version, and covers bringing the old container back, too. It allows exactly these calls. Changing a compose file always asks by itself. A CustosHome that takes no plans from an API key yet asks before each step; if you do not answer there when the new container does not stay up, the old one waits until you bring it back.

### Allow removing images

To [remove unused images](manual/versions.md#remove-unused-images) from DomusVigil, allow its key `docker.images.list` and `docker.images.remove`. The second one is locked until you allow **delete** for the key, in the row of this tool. CustosHome asks you once before, unless you set it otherwise, also for more than 100 images. The plan names how many they are, their size and where they come from, and the images by their ids; you see them by name in DomusVigil before you start.

### Allow MQTT

To [give faults and states to MQTT](manual/mqtt.md), CustosHome needs the package MQTT with a connection to your broker. Allow the key of DomusVigil the tool `mqtt.messages.publish` on **exactly this one connection**, and set it to **without asking** in two places: in the column of the key and in the column **Role: person**, because a key may never do more than its person. DomusVigil sends every few minutes, and sends nothing when it would have to ask. Let the connection write only to `domusvigil/#` and `homeassistant/device/domusvigil/config`.

## Run it safely

- **Reading, unless you start something.** DomusVigil changes something in your home only when a person who may manage starts an update or removes unused images, and only what you allow its key in CustosHome.
- **The key is the one thing worth stealing.** It is stored sealed with the key of the server (`server.key` in the data folder) and never shown again. Limit it in CustosHome to the group `service` and, if you want updates, to remove images or MQTT, to the tools above; then it opens nothing else. If you suspect someone has it, delete it in CustosHome.
- **Rights of the container.** It starts as root only to hand the data folder to its unprivileged user, then drops root for good before the app runs. That is why the compose file allows `SETUID`, `SETGID` and `CHOWN` and nothing else; the file system of the container is read-only.
- **Reach.** The compose file opens the port only on the server itself. Do not make DomusVigil reachable from the internet without need: it shows which services run at your home, and in which versions. A VPN is the better way.
- **The reading interface** is closed until you create its key under **Workbench → Reading interface**. The key only reads; it is stored as a hash and shown once.
- **Accounts.** Give people who only want to look an account of their own without the Workbench. They see the page **Status** and can change nothing.

### Where it connects to

| To                                               | What for                                                                                                         | What it tells                                   |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| your CustosHome                                  | states, versions and values, every 5 minutes unless changed                                                      | the API key                                     |
| the same CustosHome, for MQTT                    | faults, states and updates, with every change and every 5 minutes, only when you switch it on                    | everybody who may read at your broker sees them |
| the registry of an image (Docker Hub, ghcr.io …) | which version is the newest, daily unless changed                                                                | names of the images you use                     |
| `api.github.com`                                 | the newest release of a known app, daily unless changed                                                          | names of the apps you use                       |
| GitHub, endoflife.date and npm                   | newer versions of DomusVigil and its parts, only when somebody presses the button under **Workbench → Versions** | which parts are asked about                     |
| your sign-in provider                            | only when you set one up under **Sign-in protection**                                                            | who signs in and when                           |

The registry and `api.github.com` know the address of your connection as well. Turn them off under **Workbench → Settings → Version check**; then DomusVigil knows a newer version only where the system itself reports one.

## Data folder and backup

The volume `domusvigil-data` holds the database, `server.key`, the reported errors and, if you choose so under **Workbench → Logging**, the log. Back it up **as a whole** while the container is stopped; without `server.key` the stored key for CustosHome cannot be read, and you enter it again.

Instead of the volume you may mount a folder of the host, for example `/volume1/docker/domusvigil:/data`. If it belongs to a normal user, DomusVigil runs as that user; if it belongs to root, the start hands it to the user `node` (1000:1000). If it cannot be written, the page of DomusVigil says what to do.

## Update DomusVigil

```sh
docker compose pull
docker compose up -d
```

`next` is the newest state of `main`. All settings: [README](../README.md).
