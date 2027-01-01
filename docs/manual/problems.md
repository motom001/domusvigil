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

## Report a bug

**Workbench → Versions** lets you copy the details for support, **Workbench → Log** shows what happened last. Write an [issue on GitHub](https://github.com/motom001/domusvigil/issues) with them. It is public: remove addresses, names and keys first. Please report a security hole [in private](../../SECURITY.md).
