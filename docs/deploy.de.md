# DomusVigil mit Docker betreiben

[English](deploy.md) · **Deutsch**

DomusVigil läuft als ein Container. Es braucht keinen Docker-Socket und keinen Zugang zu deinen Systemen: Alles, was es über dein Zuhause weiß, fragt es bei [CustosHome](https://github.com/motom001/custoshome) ab. Dein Reverse Proxy (Nginx Proxy Manager, Caddy, Traefik …) gibt ihm eine https-Adresse.

## Schritte

1. Kopiere [`docker-compose.yml`](../docker-compose.yml) auf deinen Server und trage bei `DOMUSVIGIL_PUBLIC_URL` deine eigene Adresse ein.
2. Leite einen Hostnamen deines Reverse Proxy mit https auf `127.0.0.1:3000` dieses Servers. Läuft dein Reverse Proxy selbst in einem Container oder auf einem anderen Gerät, erreicht er diese Adresse nicht: Lege beide in ein gemeinsames Docker-Netz oder ändere die Zeile unter `ports`.
3. Starte es:

   ```sh
   docker compose up -d
   ```

4. Öffne **gleich danach** deine Adresse und richte DomusVigil ein: Sprache, dein Name, E-Mail-Adresse und ein Passwort. Wer ein frisches DomusVigil zuerst öffnet, wird sein Admin; danach ist die Einrichtung für immer zu.
5. Richte unter **Mein Konto** einen Passkey ein.

![Der Einrichtungsassistent eines frischen DomusVigil](manual/images/setup-de.webp)

## CustosHome verbinden

1. Aktualisiere CustosHome und seine Pakete, damit sie die Werkzeuge der Gruppe `service` kennen.
2. Öffne in CustosHome **Mein Konto** und lege einen API-Schlüssel für DomusVigil an.
3. Erlaube diesem Schlüssel in der Werkbank von CustosHome bei den Berechtigungen nur die Werkzeuge der Gruppe `service`. Sie lesen nur. Für Updates gilt [Updates erlauben](#updates-erlauben).
4. Öffne in DomusVigil **Werkbank → CustosHome**, trage Adresse und Schlüssel ein und speichere. **Jetzt prüfen** zeigt Schritt für Schritt, ob die Verbindung steht.

Nach der ersten Abfrage wird alles überwacht, was CustosHome meldet. Unter **Werkbank → Überwachung** lässt du weg, was nicht wichtig ist, markierst, was aus sein darf, und ordnest einen Eintrag einem anderen Dienst zu.

Eine Störung zählt erst, wenn drei Abfragen hintereinander sie gesehen haben, damit ein Neustart keinen Alarm auslöst. Das Ende einer Störung zählt sofort.

### Updates erlauben

Ohne diesen Schritt liest DomusVigil nur. Möchtest du damit [Container aktualisieren](manual/versions.de.md#ein-update-einspielen), erlaube seinem Schlüssel in der Werkbank von CustosHome mehr. Der Schlüssel braucht die Stufe **Schreiben**, und jedes ändernde Werkzeug wird in seiner eigenen Zeile geöffnet:

| Werkzeug                                                                                              | Wofür                                                          |
| ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `docker.updates.list`                                                                                 | sehen, wie weit ein Schritt ist                                |
| `docker.images.pull`                                                                                  | die neue Version laden                                         |
| `docker.containers.replace`, `docker.containers.restore`, `docker.containers.forget`                  | umstellen, den alten Container zurückholen, ihn entfernen      |
| `docker.projects.list`, dazu `files.read` und `files.edit` der Dateiablage mit deinen Compose-Dateien | nur bei festen Versionen: sie auch in der Compose-Datei ändern |

Die vier ändernden Werkzeuge sperrt das Docker-Paket, bis **jedes in seiner eigenen Zeile erlaubt ist**, in der Spalte des Schlüssels; das Paket oder eine Gruppe zu erlauben, öffnet sie nicht. Die Tabelle kann sie trotzdem grün zeigen, denn das ist das allgemeine Recht des Schlüssels. Nimm das Recht dann in der Zeile des Werkzeugs weg und erlaube es noch einmal. Ist noch eines gesperrt, hält das Update bei diesem Schritt an und nennt es.

Steht ein Schritt auf Rückfrage, reicht DomusVigil alle zusammen als **einen Plan** ein, bevor es losgeht, und du sagst einmal Ja. Die Anfrage nennt den Dienst und die Version und gilt auch für das Zurückholen des alten Containers. Sie erlaubt genau diese Aufrufe. Nach dem Ändern einer Compose-Datei fragt CustosHome immer für sich. Nimmt dein CustosHome von API-Schlüsseln noch keine Pläne an, fragt es vor jedem Schritt; antwortest du dort nicht, wenn der neue Container nicht anbleibt, wartet der alte, bis du ihn zurückholst.

### Löschen von Images erlauben

Möchtest du mit DomusVigil [ungenutzte Images löschen](manual/versions.de.md#ungenutzte-images-löschen), erlaube seinem Schlüssel `docker.images.list` und `docker.images.remove`. Das zweite ist gesperrt, bis du dem Schlüssel in der Zeile dieses Werkzeugs **Löschen** erlaubst. CustosHome fragt dich vorher einmal, wenn du es nicht anders einstellst, auch bei mehr als 100 Images. Der Plan nennt Anzahl, Größe und Herkunft und die Images mit ihren Kennungen; ihre Namen siehst du in DomusVigil, bevor du startest.

### MQTT erlauben

Möchtest du [Störungen und Zustände an MQTT geben](manual/mqtt.de.md), braucht CustosHome das Paket MQTT mit einer Verbindung zu deinem Broker. Erlaube dem Schlüssel von DomusVigil das Werkzeug `mqtt.messages.publish` für **genau diese eine Verbindung** und stelle es an zwei Stellen auf **ohne Nachfrage**: in der Spalte des Schlüssels und in der Spalte **Rolle: Person**, denn ein Schlüssel darf nie mehr als seine Person. DomusVigil sendet alle paar Minuten, und müsste es fragen, sendet es nichts. Lass die Verbindung nur auf `domusvigil/#` und `homeassistant/device/domusvigil/config` schreiben.

## Sicher betreiben

- **Nur lesen, solange du nichts startest.** DomusVigil ändert in deinem Zuhause nur etwas, wenn jemand, der verwalten darf, ein Update startet oder ungenutzte Images löscht, und nur das, was du seinem Schlüssel in CustosHome erlaubst.
- **Der Schlüssel ist das Einzige, was zu stehlen lohnt.** Er liegt versiegelt mit dem Schlüssel des Servers (`server.key` im Datenordner) und wird nie wieder angezeigt. Beschränke ihn in CustosHome auf die Gruppe `service` und, wenn du Updates, das Löschen von Images oder MQTT möchtest, auf die Werkzeuge oben, dann öffnet er sonst nichts. Vermutest du, dass ihn jemand hat, lösche ihn in CustosHome.
- **Rechte des Containers.** Er startet nur als root, um den Datenordner seinem unprivilegierten Benutzer zu geben, und legt root endgültig ab, bevor die App läuft. Deshalb erlaubt die Compose-Datei `SETUID`, `SETGID` und `CHOWN` und sonst nichts; das Dateisystem des Containers ist schreibgeschützt.
- **Erreichbarkeit.** Die Compose-Datei öffnet den Port nur auf dem Server selbst. Mach DomusVigil nicht ohne Not aus dem Internet erreichbar: Es zeigt, welche Dienste bei dir laufen und in welchen Versionen. Ein VPN ist der bessere Weg.
- **Die lesende Schnittstelle** ist zu, bis du unter **Werkbank → Lesende Schnittstelle** ihren Schlüssel erstellst. Der Schlüssel liest nur; gespeichert ist er als Hash, gezeigt wird er einmal.
- **Konten.** Gib Menschen, die nur nachsehen wollen, ein eigenes Konto ohne Werkbank. Sie sehen die Seite **Lage** und können nichts ändern.

### Wohin es sich verbindet

| Wohin                                             | Wofür                                                                                                                     | Was es verrät                               |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| dein CustosHome                                   | Zustände, Versionen und Werte, ohne Änderung alle 5 Minuten                                                               | den API-Schlüssel                           |
| dasselbe CustosHome, für MQTT                     | Störungen, Zustände und Updates, bei jeder Änderung und alle 5 Minuten, nur wenn du es einschaltest                       | wer bei deinem Broker lesen darf, sieht sie |
| die Registry eines Images (Docker Hub, ghcr.io …) | welche Version die neueste ist, täglich, wenn nicht geändert                                                              | Namen der Images, die du nutzt              |
| `api.github.com`                                  | das neueste Release einer bekannten App, täglich, wenn nicht geändert                                                     | Namen der Apps, die du nutzt                |
| GitHub, endoflife.date und npm                    | neuere Versionen von DomusVigil und seinen Bestandteilen, nur wenn jemand unter **Werkbank → Versionen** den Knopf drückt | nach welchen Bestandteilen gefragt wird     |
| dein Anbieter für die Anmeldung                   | nur wenn du ihn unter **Anmeldeschutz** einrichtest                                                                       | wer sich wann anmeldet                      |

Registry und `api.github.com` kennen auch die Adresse deines Anschlusses. Abschalten kannst du sie unter **Werkbank → Einstellungen → Versionsprüfung**; dann kennt DomusVigil eine neuere Version nur, wo das System selbst sie meldet.

## Datenordner und Sicherung

Im Volume `domusvigil-data` liegen die Datenbank, `server.key`, die gemeldeten Fehler und, wenn du es unter **Werkbank → Protokollierung** so wählst, das Protokoll. Sichere es **als Ganzes**, während der Container gestoppt ist; ohne `server.key` lässt sich der gespeicherte Schlüssel für CustosHome nicht lesen, und du trägst ihn neu ein.

Statt des Volumes kannst du einen Ordner des Servers einbinden, zum Beispiel `/volume1/docker/domusvigil:/data`. Gehört er einem normalen Benutzer, läuft DomusVigil als dieser; gehört er root, gibt der Start ihn dem Benutzer `node` (1000:1000). Kann er nicht beschrieben werden, sagt die Seite von DomusVigil, was zu tun ist.

## DomusVigil aktualisieren

```sh
docker compose pull
docker compose up -d
```

`next` ist der neueste Stand von `main`. Alle Einstellungen: [README](../README.de.md).
