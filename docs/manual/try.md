# Try it

**English** · [Deutsch](try.de.md)

DomusVigil comes with a made-up home, faults included. You can look at everything and click anywhere, and it knows nothing about your own home.

## With Docker

```sh
docker run --rm -p 3000:3000 -e DOMUSVIGIL_DEMO=1 \
  --read-only --tmpfs /tmp --security-opt no-new-privileges \
  --cap-drop ALL --cap-add SETUID --cap-add SETGID --cap-add CHOWN \
  ghcr.io/motom001/domusvigil:next
```

1. Open <http://localhost:3000>.
2. Choose the language and make up an account; it exists only on your computer.
3. When you stop the command with Ctrl+C, everything is gone again.

![The setup assistant asks for the language first](images/setup-en.webp)

## Without Docker

You need Git and Node.js 22.18 or newer.

```sh
git clone https://github.com/motom001/domusvigil.git
cd domusvigil
npm install
npm run dev
```

The terminal shows the address, and here too you make up an account first. To start over, delete the folder `.data`.

## A short tour

In the made-up home the Omada controller has stopped, storage is running low, and two services have a new version.

1. **Read the sentence at the top of the dashboard.** "One thing at home does not work: Omada." Nobody who just takes a quick look needs to know more.
2. **Open the first message** under "What there is to do". You see what it means and what you can do.
3. **Press "I know about it".** The message moves to "Settled", and the sentence on the dashboard no longer names it.
4. **Unfold Garden on the left.** The container `import` is off, yet green: it may be off.
5. **Open Workbench → Monitoring → Docker** and switch off "May be off" for `import`. Once saved, the Status page reports it as broken.

Do you like it? Then go on with [Run DomusVigil with Docker](../deploy.md).
