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

## I missed the first password

It is in the log of the first start:

```sh
docker compose logs domusvigil
```

If the log is gone and nothing is set up yet, start over: `docker compose down -v` deletes the container **and all its data**, and the next start creates a new account.

## No admin can sign in any more

Password forgotten, phone gone, passkey does not fit any more: whoever can reach the server that runs DomusVigil opens the access again. Put in the e-mail address of your admin account:

```sh
docker compose exec --user node domusvigil sh -c 'echo "EMERGENCY_ACCESS admin@example.org" > /data/RESCUE'
# half a minute later the link is in the file
docker compose exec --user node domusvigil cat /data/RESCUE
```

Open the link and set a new password. It works once and for 15 minutes. Every sign-in of this account ends, its second factor and its passkeys are removed; what is required you set up again afterwards. Without an e-mail address after the word, a new admin is made.

If `/data` is a folder of your server, you can also make and read the file `RESCUE` right there. If the folder belongs to another user, use their number instead of `node` (`ls -n` shows it).

## What DomusVigil did

**Workbench → Log** shows what happened and who asked for it: every check by hand, every search for newer versions, every change of an entry, every step of an update and every changed setting.

- **Regular checks without news** get at most one line an hour. In debug mode each has its own.
- **After a restart**, also after an update of DomusVigil, the page begins anew. It goes back 24 hours at most. `docker compose logs domusvigil` shows older lines as long as the container exists.
- **Sign-ins and changes to accounts** are kept for good in the audit log, on the same page under "Who did what".

## Report a bug

**Workbench → Versions** lets you copy the details for support, **Workbench → Log** shows what happened last. Write an [issue on GitHub](https://github.com/motom001/domusvigil/issues) with them. It is public: remove addresses, names and keys first. Please report a security hole [in private](../../SECURITY.md).
