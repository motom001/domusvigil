# Einstellen, was überwacht wird

[English](monitoring.md) · **Deutsch**

Alles, was CustosHome meldet, wird von selbst überwacht, auch Neues. Unter **Werkbank → Überwachung** passt du es an dein Zuhause an. Links wählst du das System, rechts legst du fest, was gilt, und speicherst unten.

![Die Überwachung von Docker](images/monitoring-de.webp)

## Ein Container darf aus sein

Manche Container laufen nur nachts oder nur bei Bedarf. Schalte **Darf aus sein** ein. Ist er gestoppt, bleibt er grün, mit dem Hinweis „aus, so gewollt“. Ist er aus einem anderen Grund gestört, erfährst du es trotzdem.

## Etwas nicht überwachen

Schalte **Überwachen** aus. Der Eintrag verschwindet aus der Lage. Ein ganzes System schaltest du mit **Dieses System überwachen** ab.

## Einen Eintrag zum richtigen Dienst stellen

DomusVigil ordnet Container von selbst zu, nach ihrem Image und ihrem Compose-Projekt. Passt das nicht, wähle unter **Gehört zu** einen anderen Dienst.

## Grenzen für Messwerte

Hat ein System Messwerte, etwa belegten Speicher, stehen sie unter den Einträgen. **Normal ab** und **Normal bis** legen fest, wann ein Wert auffällig wird, in der Einheit neben dem Feld. Ein leeres Feld übernimmt die übliche Grenze, die grau darin steht.

## Wie oft DomusVigil nachsieht

Unter **Wie oft und was** stellst du die Minuten zwischen zwei Prüfungen ein, von 1 bis 60. Üblich sind 5. Jede Prüfung schreibt eine Zeile ins Protokoll von CustosHome.
