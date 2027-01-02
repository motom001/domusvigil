# Manual

**English** · [Deutsch](README.de.md)

DomusVigil checks for you whether everything at home is running, and says so in one sentence. This manual leads from the first try to everyday use.

![The dashboard with a made-up home](images/dashboard-en.webp)

## Where would you like to start?

| You want to …                        | Page                                              |
| ------------------------------------ | ------------------------------------------------- |
| look around first, changing nothing  | [Try it](try.md)                                  |
| set it up on your server             | [Run DomusVigil with Docker](../deploy.md)        |
| understand what the dashboard says   | [Read the status](status.md)                      |
| get rid of a fault                   | [Fix a fault](faults.md)                          |
| know what is out of date             | [New versions](versions.md)                       |
| stop false alarms                    | [Choose what is watched](monitoring.md)           |
| get messages on your phone           | [MQTT and Home Assistant](mqtt.md)                |
| give others at home access           | [Accounts for everyone at home](accounts.md)      |
| find out why something does not work | [When DomusVigil itself has trouble](problems.md) |

## Two places to remember

- **Status** is for every day. It shows what runs, what does not, and what to do next.
- **Workbench** is for setting up: the connection to CustosHome, what is watched, the accounts. Only people who may manage see it.

## What DomusVigil cannot do yet

DomusVigil is in its first version. Still missing:

- **Messages of its own.** DomusVigil writes to nobody itself; with [MQTT and Home Assistant](mqtt.md) messages reach your phone.
- **Updates at the press of a button.** DomusVigil shows new versions and the steps; you install them by hand.
- **Proof in a real home.** The connection to CustosHome is built, but has only been tried with made-up data so far.
