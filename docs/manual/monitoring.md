# Choose what is watched

**English** · [Deutsch](monitoring.de.md)

Everything CustosHome reports is watched by itself, new things too. Under **Workbench → Monitoring** you fit it to your home. Choose the system on the left, set what applies on the right, and save at the bottom.

![Monitoring of Docker](images/monitoring-en.webp)

## A container may be off

Some containers run only at night or only when needed. Switch on **May be off**. When it is stopped it stays green and says "off, as intended". When it is broken for another reason, you still learn of it.

## Do not watch something

Switch off **Watch**. The entry disappears from the Status page. **Watch this system** switches off a whole system.

## Put an entry with the right service

DomusVigil assigns containers by itself, by their image and their compose project. If that does not fit, choose another service under **Belongs to**.

## Limits for values

When a system has values, such as storage used, they stand below the entries. **Normal from** and **Normal up to** decide when a value becomes noticeable, in the unit beside the field. An empty field takes the usual limit, shown in it in grey.

## How often DomusVigil looks

Under **How often and what** you set the minutes between two checks, from 1 to 60. The usual is 5. Each check writes a line into the log of CustosHome.
