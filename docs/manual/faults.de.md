# Eine Störung beheben

[English](faults.md) · **Deutsch**

Klicke auf dem Dashboard auf die Meldung. Sie beantwortet immer dieselben Fragen: Was ist los und seit wann? Was bedeutet das? Was kannst du tun? Und wo?

![Eine Störung mit ihrer Bedeutung und den Schritten](images/fault-de.webp)

## Schritt für Schritt

1. **Lies „Was das bedeutet“.** Oft läuft das meiste weiter, und es eilt weniger als gedacht.
2. **Folge „Was du tun kannst“** von oben nach unten.
3. **Warte die nächste Prüfung ab.** Läuft es wieder, wird der Eintrag von selbst grün. Abhaken musst du nichts.

DomusVigil greift nicht selbst ein. Einen Container startest du dort, wo du es immer tust.

## Ein bekanntes Problem ausblenden

**Ist bekannt** passt, wenn du das Problem kennst und nichts mehr davon hören willst. Der Eintrag wandert von **Offen** nach **Erledigt**, mit dem Zeichen „bekannt“ und deiner Notiz. Er zählt nirgends mehr mit, und sein Dienst gilt nicht mehr als auffällig.

Das gilt, bis sich der Zustand ändert:

- Kommt etwas anderes dazu oder wird es mehr, steht der Eintrag wieder unter **Offen**. Ein Beispiel: Der Container meldet nicht nur ein Problem, sondern steht still.
- War zwischendurch alles in Ordnung, zählt das nächste Problem wieder.
- Antwortet das System eine Weile nicht, bleibt der Vermerk.

Mit **Nicht mehr bekannt** nimmst du es jederzeit zurück.

## Für eine Weile Ruhe

**Stummschalten für** 1 Stunde, 8 Stunden, 1 Tag oder 1 Woche passt, wenn du gerade daran arbeitest. Der Eintrag wird grau und taucht nicht unter „Was zu tun ist“ auf. Danach zählt er wieder, oder schon früher mit **Nicht mehr stumm**.

Soll etwas dauerhaft aus sein dürfen, stelle das besser [in der Überwachung](monitoring.de.md#ein-container-darf-aus-sein) ein.

## Etwas ist „Nicht mehr da“

CustosHome nennt den Eintrag nicht mehr. Hast du ihn entfernt oder umbenannt, drücke **Vergessen**. Sonst starte ihn oder lege ihn neu an.

## Dir selbst helfen

- **Deine Notizen** gehören zum Eintrag. Schreib auf, was beim letzten Mal geholfen hat. Alle mit einem Konto können sie lesen, also gehören keine Passwörter hinein.
- **Früher** listet vergangene Störungen mit Anfang und Ende. So fällt auf, was immer wieder ausfällt.

## Einzelne Messwerte

Messwerte stehen auf der Seite des Eintrags, zu dem sie gehören. Bei Messwerten gilt das für jeden Wert einzeln: **Mehr** neben dem Wert öffnet „Ist bekannt“, Stummschalten und Notizen. Ein Beispiel ist ein Reserve-Mobilteil an der FRITZ!Box, das nicht verbunden ist und es auch nicht sein soll.

**Zeigen, welche** unter einem Messwert listet die Einträge hinter der Zahl, etwa nicht erreichbare Geräte, Integrationen, die nicht laden, oder wartende Updates. Hat das System eine Seite für einen Eintrag, führt der Pfeil ↗ neben seinem Namen dorthin. Die Liste gibt es, sobald das Paket in CustosHome die Einträge nennt.

- Ein bekannter Wert macht seinen Eintrag nicht mehr auffällig. Er bleibt in der Liste, mit „bekannt“ und deiner Notiz. Alle anderen Werte werden weiter überwacht.
- Anders als beim ganzen Eintrag bleibt der Vermerk, auch wenn zwischendurch alles in Ordnung war, bis du **Nicht mehr bekannt** wählst.
- Er gilt für den Zustand, den du akzeptiert hast. Wird eine Zahl um mehr als etwa 5 % schlechter, meldet DomusVigil sie wieder.

## Wer das darf

„Ist bekannt“, Stummschalten, „Vergessen“ und das Ändern der Notizen gibt es nur für Konten, die verwalten dürfen.
