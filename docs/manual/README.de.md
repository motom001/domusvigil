# Handbuch

[English](README.md) · **Deutsch**

DomusVigil schaut für dich nach, ob zu Hause alles läuft, und sagt es in einem Satz. Dieses Handbuch führt vom ersten Ausprobieren bis zum täglichen Gebrauch.

![Das Dashboard mit einem ausgedachten Zuhause](images/dashboard-de.webp)

## Womit möchtest du anfangen?

| Du möchtest …                             | Seite                                                    |
| ----------------------------------------- | -------------------------------------------------------- |
| erst einmal schauen, ohne etwas zu ändern | [Ausprobieren](try.de.md)                                |
| es auf deinem Server einrichten           | [DomusVigil mit Docker betreiben](../deploy.de.md)       |
| verstehen, was das Dashboard dir sagt     | [Die Lage lesen](status.de.md)                           |
| eine Störung loswerden                    | [Eine Störung beheben](faults.de.md)                     |
| wissen, was veraltet ist                  | [Neue Versionen](versions.de.md)                         |
| Fehlalarme abstellen                      | [Einstellen, was überwacht wird](monitoring.de.md)       |
| Nachrichten aufs Handy bekommen           | [MQTT und Home Assistant](mqtt.de.md)                    |
| anderen im Haus einen Zugang geben        | [Konten für alle im Haus](accounts.de.md)                |
| wissen, warum etwas nicht klappt          | [Wenn DomusVigil selbst nicht mitspielt](problems.de.md) |

## Zwei Orte, die du dir merken kannst

- **Lage** ist für jeden Tag. Hier steht, was läuft, was nicht läuft und was als Nächstes zu tun ist.
- **Werkbank** ist zum Einrichten: die Verbindung zu CustosHome, was überwacht wird, die Konten. Nur wer verwalten darf, sieht sie.

## Was DomusVigil tut und was bei dir bleibt

Von sich aus schaut DomusVigil nur. Es ändert nur etwas, wenn jemand, der verwalten darf, es startet:

- **Einen Container aktualisieren,** auf der Seite seiner neuen Version: [Update einspielen](versions.de.md#ein-update-einspielen).
- **Images löschen, die kein Container nutzt:** [Ungenutzte Images löschen](versions.de.md#ungenutzte-images-löschen).

CustosHome muss [beides erst erlauben](../deploy.de.md#updates-erlauben). Bei dir bleibt:

- **Alles, was kein Container ist,** und DomusVigil selbst, CustosHome und dein Reverse Proxy. DomusVigil zeigt die neue Version, [eingespielt wird sie von dir](versions.de.md#was-du-selbst-aktualisierst).
- **Die Sicherung vor einem Update.** DomusVigil fragt danach, macht aber keine.
- **Nachrichten.** DomusVigil schreibt selbst niemandem; mit [MQTT und Home Assistant](mqtt.de.md) kommen Nachrichten aufs Handy.
