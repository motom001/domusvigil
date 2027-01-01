# Neue Versionen

[English](versions.md) · **Deutsch**

Unter **Neue Versionen** steht jeder Dienst, für den es etwas Neueres gibt. Die Tabelle zeigt, was läuft und was neuer ist; Darunter steht, woher DomusVigil das weiß; **Was ist neu** führt zur Veröffentlichung genau dieser Version, wenn DomusVigil sie auf GitHub findet, sonst dorthin, wo das Image herkommt.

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

## Eine Version überspringen

Interessiert dich eine neue Version nicht, wähle **Überspringen**. Der Dienst verschwindet dann aus **Neue Versionen**, und die nächste Version wird wieder angezeigt. Ohne Nummer richtet sich DomusVigil nach dem Image: Sobald es ein anderes gibt, erfährst du davon. **Wieder anzeigen** auf der Seite des Dienstes nimmt es zurück. Überspringen können nur Konten, die verwalten dürfen.

## Woher DomusVigil das weiß

- **Vom System selbst,** wenn es seine Updates meldet.
- **Aus dem Internet,** bei Containern: Täglich, wenn du es nicht [anders einstellst](monitoring.de.md), fragt DomusVigil die Registry des Images oder GitHub.

Bei einem Tag wie `latest` vergleicht es das Image dahinter, bei einer festen Version wie `2026.12.2` sucht es nach einer höheren. Deshalb kann bekannt sein, dass es etwas Neueres gibt, obwohl niemand die Nummer nennt.

Die Nummern kommen aus dem Image selbst oder aus der Liste der Tags bei Docker Hub, die Änderungen aus den Veröffentlichungen auf GitHub.

Die gefragten Stellen erfahren, nach welchen Images gefragt wird, und sehen die Adresse deines Anschlusses. Möchtest du das nicht, schalte es unter **Werkbank → Einstellungen → Versionsprüfung** ab. Dann steht bei diesen Containern, dass die Suche ausgeschaltet ist.
