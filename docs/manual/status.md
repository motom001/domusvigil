# Read the status

**English** · [Deutsch](status.de.md)

The Status page opens with the **dashboard**. It gets more detailed from top to bottom; most of the time the first sentence is enough.

![The dashboard](images/dashboard-en.webp)

1. **The sentence** says whether everything works and names the services concerned.
2. **The four numbers** count what is broken, noticeable, in order and new. A click on Broken, Noticeable or New versions shows the entries behind them.
3. **"What there is to do"** lists every open matter with its next step, the most urgent first.

Below the sentence you see **how fresh this is**: the last status check and the last version check, each with date and time. **Check status now** and **Check versions now** fetch both anew at once. The names before them lead to the settings for how often DomusVigil does this by itself. The same stands in the Workbench under **Overview**. Only accounts that may manage see the buttons and links.

For the version check the oldest answer counts: when DomusVigil asks about a single image again after a failure, that does not make the rest any newer.

## The traffic light

| Colour | Word       | Means                                            |
| ------ | ---------- | ------------------------------------------------ |
| Red    | broken     | Something does not work, act now                 |
| Yellow | noticeable | Still works, needs attention soon                |
| Green  | in order   | Nothing to do                                    |
| Grey   | unknown    | Cannot be checked at the moment, or you muted it |

**New versions** are blue and do not change the traffic light. Otherwise it would nearly always be yellow, and nobody would look any more.

## Services, not containers

On the left every service stands once, in groups such as Network, Smart home or Media. Unfold it to see its parts: the app, its container and, when there is something newer, the version. Values stand with the part they belong to, such as phone numbers and handsets with Telephony. Folded, it shows the worst state of its parts, so nothing stays hidden.

The page of a part that is in order says what was checked for that, and shows its version and its values.

Above the groups are **Broken**, **Noticeable** and **New versions** with their numbers. The search field on top finds a service by name.

## Open and settled

Under **Broken** and **Noticeable** you switch between **Open** and **Settled**. The numbers on the left and on the dashboard count only what is open. A fault that is over moves to Settled by itself, and so does what you mark as [known](faults.md#hide-a-problem-you-know-about). There you still read what it was, from when to when it lasted, how it ended and your notes. If you have its page open at that moment, it stays and says that it is over.

It also counts as settled when the entry is not named any more, when you stop watching it, or when you allow it to be off. As long as CustosHome cannot check an entry, its fault is not settled. The last 100 are kept.

## Why not every little thing turns red

- **Look three times.** A fault counts only once three checks in a row have seen it. Until then the entry says "being checked". A restart therefore raises no alarm. To be quick all the same, DomusVigil then looks again after one minute.
- **The end counts at once.** When something works again, it turns green with the next check.
- **Only the cause is red.** When the container of the Omada controller has stopped, the controller itself is not broken as well but unknown, with a link to the cause.

## On a phone

The dashboard adapts. **‹ All services** takes you to the navigation.
