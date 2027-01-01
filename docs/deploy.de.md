# DomusVigil mit Docker betreiben

[English](deploy.md) · **Deutsch**

DomusVigil läuft als ein Container. Es braucht keinen Docker-Socket und keinen Zugang zu deinen Systemen: Alles, was es über dein Zuhause weiß, fragt es bei [CustosHome](https://github.com/motom001/custoshome) ab. Dein Reverse Proxy (Nginx Proxy Manager, Caddy, Traefik …) gibt ihm eine https-Adresse.

## Schritte

1. Kopiere [`docker-compose.yml`](../docker-compose.yml) auf deinen Server und trage bei `DOMUSVIGIL_PUBLIC_URL` deine eigene Adresse ein.
2. Leite einen Hostnamen deines Reverse Proxy mit https auf `127.0.0.1:3000` dieses Servers. Läuft dein Reverse Proxy selbst in einem Container oder auf einem anderen Gerät, erreicht er diese Adresse nicht: Lege beide in ein gemeinsames Docker-Netz oder ändere die Zeile unter `ports`.
3. Starte es und lies im Log das erste Konto und sein Passwort. Das Passwort steht dort nur dieses eine Mal:

   ```sh
   docker compose up -d
   docker compose logs domusvigil
   ```

4. Melde dich an und ändere das Passwort unter **Mein Konto**; noch besser ist ein Passkey.

## CustosHome verbinden

1. Aktualisiere CustosHome und seine Pakete, damit sie die Werkzeuge der Gruppe `service` kennen.
2. Öffne in CustosHome **Mein Konto** und lege einen API-Schlüssel für DomusVigil an.
3. Erlaube diesem Schlüssel in der Werkbank von CustosHome bei den Berechtigungen nur die Werkzeuge der Gruppe `service`. Sie lesen nur.
4. Öffne in DomusVigil **Werkbank → CustosHome**, trage Adresse und Schlüssel ein und speichere. **Jetzt prüfen** zeigt Schritt für Schritt, ob die Verbindung steht.

Nach der ersten Abfrage wird alles überwacht, was CustosHome meldet. Unter **Werkbank → Überwachung** lässt du weg, was nicht wichtig ist, markierst, was aus sein darf, und ordnest einen Eintrag einem anderen Dienst zu.

Eine Störung zählt erst, wenn drei Abfragen hintereinander sie gesehen haben, damit ein Neustart keinen Alarm auslöst. Das Ende einer Störung zählt sofort.

## Sicher betreiben

- **Nur lesen.** DomusVigil ändert nichts in deinem Zuhause und spielt keine Updates ein.
- **Der Schlüssel ist das Einzige, was zu stehlen lohnt.** Er liegt versiegelt mit dem Schlüssel des Servers (`server.key` im Datenordner) und wird nie wieder angezeigt. Beschränke ihn in CustosHome auf die Gruppe `service`, dann öffnet er sonst nichts. Vermutest du, dass ihn jemand hat, lösche ihn in CustosHome.
- **Rechte des Containers.** Er startet nur als root, um den Datenordner seinem unprivilegierten Benutzer zu geben, und legt root endgültig ab, bevor die App läuft. Deshalb erlaubt die Compose-Datei `SETUID`, `SETGID` und `CHOWN` und sonst nichts; das Dateisystem des Containers ist schreibgeschützt.
- **Erreichbarkeit.** Die Compose-Datei öffnet den Port nur auf dem Server selbst. Mach DomusVigil nicht ohne Not aus dem Internet erreichbar: Es zeigt, welche Dienste bei dir laufen und in welchen Versionen. Ein VPN ist der bessere Weg.
- **Konten.** Gib Menschen, die nur nachsehen wollen, ein eigenes Konto ohne Werkbank. Sie sehen die Seite **Lage** und können nichts ändern.

### Wohin es sich verbindet

| Wohin                                             | Wofür                                                                 | Was es verrät                  |
| ------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------ |
| dein CustosHome                                   | Zustände, Versionen und Werte, ohne Änderung alle 5 Minuten           | den API-Schlüssel              |
| die Registry eines Images (Docker Hub, ghcr.io …) | welche Version die neueste ist, täglich, wenn nicht geändert          | Namen der Images, die du nutzt |
| `api.github.com`                                  | das neueste Release einer bekannten App, täglich, wenn nicht geändert | Namen der Apps, die du nutzt   |

Die letzten beiden kennen auch die Adresse deines Anschlusses. Abschalten kannst du sie unter **Werkbank → Einstellungen → Versionsprüfung**; dann kennt DomusVigil eine neuere Version nur, wo das System selbst sie meldet.

## Datenordner und Sicherung

Im Volume `domusvigil-data` liegen die Datenbank und `server.key`. Sichere **beide zusammen**, während der Container gestoppt ist; ohne `server.key` lässt sich der gespeicherte Schlüssel für CustosHome nicht lesen, und du trägst ihn neu ein.

Statt des Volumes kannst du einen Ordner des Servers einbinden, zum Beispiel `/volume1/docker/domusvigil:/data`. Gehört er einem normalen Benutzer, läuft DomusVigil als dieser; gehört er root, gibt der Start ihn dem Benutzer `node` (1000:1000). Kann er nicht beschrieben werden, sagt die Seite von DomusVigil, was zu tun ist.

## DomusVigil aktualisieren

```sh
docker compose pull
docker compose up -d
```

`next` ist der neueste Stand von `main`. Alle Einstellungen: [README](../README.de.md).
