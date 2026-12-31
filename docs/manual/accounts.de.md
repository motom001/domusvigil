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

## Mein Konto

Oben rechts neben deinem Namen öffnest du **Mein Konto**:

- **Benutzerkonto:** Name, Bild und Sprache
- **Sicherheit:** Passwort, Passkeys, zweiter Faktor und die Geräte, auf denen du angemeldet bist
- **Darstellung:** Schriftgröße und Design

Ein Passkey ist am bequemsten: Du meldest dich mit Fingerabdruck, Gesicht oder Geräte-PIN an. Dafür braucht DomusVigil eine feste Adresse mit `https://`.
