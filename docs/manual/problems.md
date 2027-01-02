# When DomusVigil itself has trouble

**English** · [Deutsch](problems.de.md)

## "DomusVigil cannot see at the moment how the home is doing"

The connection to CustosHome does not work. Your services may still run. The notice below names the reason:

| Notice                                                     | What helps                                                                             |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| CustosHome does not answer                                 | Check that CustosHome runs and can be reached from the server of DomusVigil            |
| CustosHome refuses the API key                             | Create a new key in CustosHome and enter it under **Workbench → CustosHome**           |
| CustosHome does not offer its service tools                | Update CustosHome and its packages, and allow the key the tools of the group `service` |
| CustosHome answers in a way DomusVigil does not understand | Check the address: does it really lead to CustosHome?                                  |

**Check now** under **Workbench → CustosHome** tries again at once. Below the buttons you see step by step what DomusVigil asks for, what came back and which system gave no answer.

## I see a home that is not mine

Then `DOMUSVIGIL_DEMO` is on and CustosHome is not connected yet. As soon as the connection is saved, DomusVigil shows your own.

## An entry cannot be checked

"Unknown" means that this system gave no answer. Open it yourself and look. If it works, its connection in CustosHome is the likely reason.

## Something is broken, but the status is green

- **Did it just happen?** A fault counts after three checks. "Last checked" shows when the last one was.
- **Is it watched?** Look under **Workbench → Monitoring** whether it is switched off there or "May be off" is set.
- **Does CustosHome know it?** DomusVigil sees only what CustosHome shows it.

## Nothing arrives at MQTT

**Workbench → MQTT** names the reason, and **Send now** tries again at once. DomusVigil also keeps trying by itself and then sends how things are at that moment.

| Notice                                                     | What helps                                                                        |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------- |
| CustosHome does not offer the tool `mqtt.messages.publish` | Add the package MQTT in CustosHome and allow the key the tool on its connection   |
| CustosHome would ask you about every message               | Set the tool to "without asking" for the key of DomusVigil and for "Role: person" |
| The key may use several MQTT connections                   | Allow it exactly one                                                              |
| Not everything arrives                                     | The notice names the topic and the reason. Check where the connection may write   |

## Somebody else has set DomusVigil up

A fresh DomusVigil belongs to whoever opens it first. If that was not you and nothing is set up yet, start over: `docker compose down -v` deletes the container **and all its data**. Start it again and open it at once.

## No admin can sign in any more

Password forgotten, phone gone, passkey does not fit any more: whoever can reach the server that runs DomusVigil opens the access again. Put in the e-mail address of your admin account:

```sh
owner=$(docker compose exec -T domusvigil stat -c %u:%g /data)
docker compose exec --user "$owner" domusvigil sh -c 'echo "EMERGENCY_ACCESS admin@example.org" > /data/RESCUE'
# half a minute later the link is in the file
docker compose exec --user "$owner" domusvigil cat /data/RESCUE
```

Open the link and set a new password. It works once and for 15 minutes. Every sign-in of this account ends, its second factor and its passkeys are removed; what is required you set up again afterwards. Without an e-mail address after the word, a new admin is made.

If `/data` is a folder of your server, you can also make and read the file `RESCUE` right there.

## What DomusVigil did

**Workbench → Log** shows what happened and who asked for it: every check by hand, every search for newer versions, every change of an entry, every step of an update and every changed setting.

![The log with sign-ins, checks and searches](images/log-en.webp)

- **Regular checks without news** get at most one line an hour. In debug mode each has its own.
- **Sign-ins, changes to accounts and every change somebody makes** stand there too, with the name.
- **How long it goes back** you choose under **Workbench → Settings → Logging**. At first the log lies in memory, goes back 24 hours and begins anew after a restart or an update. Choose **On the disk** and it outlives both. A log server can get every entry as well.
- **Sign-ins and changes to accounts** are also kept for good in the audit log, on the same page under "Who did what".

**Workbench → System health** shows how busy DomusVigil is and how full its folder is.

## Lock DomusVigil for a while

Before you work on the server, or when you suspect that somebody uses an account who should not, switch on **maintenance mode**. Search for it in the Workbench; it is not in the navigation. Everyone except those who manage is signed out, at once or after an announcement, and other programs get no answer. Your home is watched all the same, and messages through MQTT go on.

## Report a bug

**Report an error** in the menu under your name tells whoever manages DomusVigil at your home; it arrives under **Workbench → Errors**. Nothing of it leaves your home.

To tell the project, **Workbench → Versions** lets you copy the details for support, **Workbench → Log** shows what happened last. Write an [issue on GitHub](https://github.com/motom001/domusvigil/issues) with them. It is public: remove addresses, names and keys first. Please report a security hole [in private](../../SECURITY.md).
