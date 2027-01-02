# What DomusVigil does

**English** · [Deutsch](overview.de.md)

DomusVigil checks for you whether everything at home is running, and says so in one sentence. It reads the state of your systems through CustosHome, and changes something only when somebody starts it.

![The dashboard with a made-up home](images/dashboard-en.webp)

## Two places to remember

- **Status** is for every day. It shows what runs, what does not, and what to do next.
- **Workbench** is for setting up: the connection to CustosHome, what is watched, the accounts. Only people who may manage see it.

## What DomusVigil does, and what it leaves to you

By itself DomusVigil only looks. It changes something only when a person who may manage starts it:

- **Update a container** from the page of its new version: [Install an update](versions.md#install-an-update).
- **Remove images no container uses:** [Remove unused images](versions.md#remove-unused-images).

CustosHome has to [allow both](../deploy.md#allow-updates) first. What stays with you:

- **Everything that is no container,** and DomusVigil itself, CustosHome and your reverse proxy. DomusVigil shows the new version, you [install it yourself](versions.md#what-you-update-yourself).
- **The backup before an update.** DomusVigil asks for it, but makes none.
- **Messages.** DomusVigil writes to nobody itself; with [MQTT and Home Assistant](mqtt.md) messages reach your phone.
