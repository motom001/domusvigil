# Neue Versionen

[English](versions.md) · **Deutsch**

Unter **Neue Versionen** steht jeder Dienst, für den es etwas Neueres gibt. Die Tabelle zeigt, was läuft und was neuer ist; Darunter steht, woher DomusVigil das weiß; **Was ist neu** führt zur Veröffentlichung genau dieser Version, wenn DomusVigil sie auf GitHub findet, sonst dorthin, wo das Image herkommt.

![Eine neue Version für Home Assistant](images/versions-de.webp)

## Ein Update einspielen

Von selbst spielt DomusVigil nichts ein. Die laufende Version funktioniert weiter, du hast also Zeit.

Bei einem Container wählst du **Aktualisieren**, neben **Überspringen**. Ein Fenster sagt dir, was du vorher wissen solltest, und es geht erst los, wenn du es willst:

- **Die Version.** Steht in deiner Compose-Datei eine feste Version, wählst du, wohin es geht, auch zu einer dazwischen. Bei einem Tag wie `latest` ist es immer die neueste.
- **Was sich ändert**, und wie lange der Dienst weg ist.
- **Deine Sicherung.** DomusVigil legt keine an. Du bestätigst, dass du eine hast oder bewusst ohne weitermachst. Meldet der Dienst seine letzte Sicherung, zeigt das Fenster, wann sie war.

Danach siehst du jeden Schritt: neue Version laden, umstellen, nachsehen, ob der Dienst läuft, alten Container entfernen. Eine feste Version ändert DomusVigil auch in der Compose-Datei, oder es zeigt dir die Zeile, die du ändern musst. Fragt CustosHome dich vorher, steht das auf der Seite, und nach deiner Antwort geht es weiter.

Bleibt der neue Container nicht an, kommt der alte von selbst zurück. Läuft er, aber DomusVigil kann nicht feststellen, ob der Dienst funktioniert, bleibt der alte Container da und du entscheidest: noch einmal nachsehen, die neue Version behalten oder die alte zurückholen. **Daten, die die neue Version geändert hat, kommen mit dem alten Container nicht zurück**; das kann nur eine Sicherung.

Aktualisieren können nur Konten, die verwalten dürfen. CustosHome muss es vorher erlauben: [Updates erlauben](../deploy.de.md#updates-erlauben).

### Was du selbst aktualisierst

Sich selbst, CustosHome und deinen Reverse-Proxy aktualisiert DomusVigil nicht: Fällt davon etwas aus, ist niemand mehr da, der die alte Version zurückholt. Auch ein Container, der nicht läuft, mehrfach läuft oder auf einen Digest festgelegt ist, bleibt bei dir, ebenso jedes System, das kein Container ist.

1. Lies, was sich ändert.
2. Lege eine Sicherung an.
3. Spiele das Update im System selbst ein. Bei einem Container mit Docker Compose geht das im Ordner des Projekts so:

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
