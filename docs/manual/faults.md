# Fix a fault

**English** · [Deutsch](faults.de.md)

Click the message on the dashboard. It always answers the same questions: what is wrong and since when? What does it mean? What can you do? And where?

![A fault with its meaning and the steps](images/fault-en.webp)

## Step by step

1. **Read "What this means".** Often most things go on working, and it is less urgent than it looks.
2. **Follow "What you can do"** from top to bottom.
3. **Wait for the next check.** When it works again, the entry turns green by itself. There is nothing to tick off.

DomusVigil does not step in itself. You start a container where you always do.

## Hide a problem you know about

**I know about it** fits when you know the problem and want to hear no more of it. The entry moves from **Open** to **Settled**, with the mark "known" and your note. It counts nowhere any more, and its service is no longer noticeable.

This holds until the state changes:

- When something else comes up or it gets worse, the entry is back under **Open**. An example: the container does not just report a problem but has stopped.
- When all was well in between, the next problem counts again.
- When the system gives no answer for a while, the mark stays.

**No longer known** takes it back at any time.

## Quiet for a while

**Mute for** 1 hour, 8 hours, 1 day or 1 week fits when you are working on it. The entry turns grey and does not show under "What there is to do". Afterwards it counts again, or earlier with **Unmute**.

If something may be off for good, set that [under Monitoring](monitoring.md#a-container-may-be-off) instead.

## Something is "No longer there"

CustosHome does not name the entry any more. If you removed or renamed it, press **Forget**. Otherwise start it or create it again.

## Help your future self

- **Your notes** belong to the entry. Write down what helped last time. Everyone with an account can read them, so passwords do not belong there.
- **Earlier** lists past faults with their beginning and end. That shows what keeps failing.

## Single values

Values stand on the page of the entry they belong to. For values this works for each one by itself: **More** beside the value opens "I know about it", muting and notes. An example is a spare handset of the FRITZ!Box that is not connected and is not meant to be.

**Show which ones** below a value lists the entries behind the number, such as devices that are not reachable, integrations that do not load or waiting updates. Where the system has a page for an entry, the arrow ↗ beside its name leads there. The list is there as soon as the package in CustosHome names the entries.

- A known value no longer makes its entry noticeable. It stays in the list, with "known" and your note. All other values are still watched.
- Unlike with a whole entry the mark stays, also when all was well in between, until you choose **No longer known**.
- It holds for the state you accepted. When a number gets worse by more than about 5 %, DomusVigil reports it again.

## Who may do this

"I know about it", muting, "Forget" and changing the notes are only for accounts that may manage.
