# Ausprobieren

[English](try.md) · **Deutsch**

DomusVigil bringt ein ausgedachtes Zuhause mit, Störungen inklusive. So kannst du alles ansehen und anklicken, ohne dass es dein eigenes Zuhause kennt.

## Mit Docker

```sh
docker run --rm -p 3000:3000 -e DOMUSVIGIL_DEMO=1 \
  --read-only --tmpfs /tmp --security-opt no-new-privileges \
  --cap-drop ALL --cap-add SETUID --cap-add SETGID --cap-add CHOWN \
  ghcr.io/motom001/domusvigil:next
```

1. Im Terminal erscheint eine Zeile mit dem ersten Konto, `admin@example.org`, und seinem Passwort. Es wird nur dieses eine Mal gezeigt.
2. Öffne <http://localhost:3000> und melde dich damit an.
3. Beendest du den Befehl mit Strg+C, ist alles wieder weg.

## Ohne Docker

Du brauchst Git und Node.js ab Version 22.18.

```sh
git clone https://github.com/motom001/domusvigil.git
cd domusvigil
npm install
npm run dev
```

Auch hier stehen Adresse und Passwort im Terminal. Um neu anzufangen, lösche den Ordner `.data`.

## Ein kleiner Rundgang

Im ausgedachten Zuhause steht der Omada-Controller still, der Speicher wird knapp, und zwei Dienste haben eine neue Version.

1. **Lies den Satz oben auf dem Dashboard.** „Zu Hause funktioniert etwas nicht: Omada.“ Mehr muss niemand wissen, der nur kurz nachsieht.
2. **Öffne die erste Meldung** unter „Was zu tun ist“. Du siehst, was sie bedeutet und was du tun kannst.
3. **Drücke „Ist bekannt“.** Die Meldung wandert nach „Erledigt“, und der Satz auf dem Dashboard nennt sie nicht mehr.
4. **Klappe links Garden auf.** Der Container `import` ist aus, aber grün: Er darf aus sein.
5. **Öffne Werkbank → Überwachung → Docker** und schalte dort bei `import` „Darf aus sein“ aus. Nach dem Speichern meldet ihn die Lage als gestört.

Gefällt es dir? Dann geht es weiter mit [DomusVigil mit Docker betreiben](../deploy.de.md).
