# Neue Versionen

[English](versions.md) · **Deutsch**

Unter **Neue Versionen** steht jeder Dienst, für den es etwas Neueres gibt. Die Tabelle zeigt, was läuft und was neuer ist; **Was ist neu** führt, wo bekannt, zu den Änderungen.

![Eine neue Version für Home Assistant](images/versions-de.webp)

## Ein Update einspielen

DomusVigil spielt nichts ein, auch nicht von selbst. Die laufende Version funktioniert weiter, du hast also Zeit.

1. Lies, was sich ändert.
2. Lege eine Sicherung an.
3. Spiele das Update ein: im System selbst, oder bei einem Container, indem du das neue Image lädst und den Container neu anlegst. Mit Docker Compose geht das im Ordner des Projekts so:

   ```sh
   docker compose pull
   docker compose up -d
   ```

   Steht in deiner Compose-Datei eine feste Version, ändere sie vorher dort.

## Woher DomusVigil das weiß

- **Vom System selbst,** wenn es seine Updates meldet.
- **Aus dem Internet,** bei Containern: Einmal am Tag fragt DomusVigil die Registry des Images oder GitHub.

Bei einem Tag wie `latest` vergleicht es das Image dahinter, bei einer festen Version wie `2026.12.2` sucht es nach einer höheren.

Die gefragten Stellen erfahren, nach welchen Images gefragt wird, und sehen die Adresse deines Anschlusses. Möchtest du das nicht, schalte es unter **Werkbank → Überwachung → Wie oft und was** ab. Dann steht bei diesen Containern „nicht nachgesehen“.
