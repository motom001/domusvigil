# Konten für alle im Haus

[English](accounts.md) · **Deutsch**

„Liegt es am Internet oder an meinem Handy?“ Mit einem eigenen Konto kann jeder im Haus selbst nachsehen. Ein gewöhnliches Konto sieht die Lage, aber nicht die Werkbank, und kann nichts verstellen.

![Das Dashboard am Handy](images/phone-de.webp)

## Jemanden einladen

1. Öffne **Werkbank → Benutzer** und drücke **+ Benutzer**.
2. Trage Name und E-Mail-Adresse ein und drücke **Benutzer anlegen und einladen**.
3. DomusVigil zeigt einen Link. Gib ihn persönlich weiter, denn DomusVigil verschickt selbst noch keine E-Mails. Er gilt sieben Tage und funktioniert einmal.
4. Die eingeladene Person öffnet den Link und wählt ihr Passwort.

Damit der Link auf anderen Geräten funktioniert, muss [`DOMUSVIGIL_PUBLIC_URL`](../deploy.de.md#schritte) stimmen.

Soll jemand mit verwalten, vergibst du das danach beim Benutzer unter **Rollen und Berechtigungen**.

## Passkey oder zweiten Faktor vorschreiben

Ein Passwort allein lässt sich erraten oder stehlen. Unter **Werkbank → Einstellungen → Anmeldeschutz** verlangst du mehr, getrennt für alle, die verwalten dürfen, und für alle anderen:

- **Zwei-Faktor-Anmeldung:** ein Code aus einer Authenticator-App oder ein Passkey.
- **Nur Passkeys:** Die Authenticator-App genügt dann nicht. Das geht erst mit einer festen Adresse mit `https://` ([`DOMUSVIGIL_PUBLIC_URL`](../deploy.de.md#schritte)).

Die Pflicht gilt ab der nächsten Anmeldung: Wer sie noch nicht erfüllt, sieht nur die Einrichtung, bis sie erledigt ist. Wer schon angemeldet ist, arbeitet weiter und bekommt einen Hinweis.

**Damit du dich nicht aussperrst:** Richte zuerst für dich selbst einen Passkey ein, am besten einen zweiten auf einem anderen Gerät. Wer den Anmeldeschutz verwaltet, kann die Pflicht für Verwaltende auch auf der Einrichtungsseite nach der Anmeldung noch ausschalten.

**Gerät verloren?** Ein Admin öffnet **Werkbank → Benutzer**, wählt die Person und setzt dort den zweiten Faktor oder die Passkeys zurück. Kommt kein Admin mehr hinein, hilft der [Notfallzugang](problems.de.md#kein-admin-kann-sich-mehr-anmelden).

## Mein Konto

Oben rechts neben deinem Namen öffnest du **Mein Konto**:

- **Benutzerkonto:** Name, Bild und Sprache
- **Sicherheit:** Passwort, Passkeys, zweiter Faktor und die Geräte, auf denen du angemeldet bist
- **Darstellung:** Schriftgröße und Design

Ein Passkey ist am bequemsten: Du meldest dich mit Fingerabdruck, Gesicht oder Geräte-PIN an. Dafür braucht DomusVigil eine feste Adresse mit `https://`.
