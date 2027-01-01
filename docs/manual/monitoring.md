# Choose what is watched

**English** · [Deutsch](monitoring.de.md)

Everything CustosHome reports is watched by itself, new things too. Under **Workbench → Monitoring** you fit it to your home. Choose the system on the left, set what applies on the right, and save at the bottom.

![Monitoring of Docker](images/monitoring-en.webp)

## What a system checks

At the top of each system stands what DomusVigil checks there and what for. **What it can report** lists the possible faults. In the table, **Now** is the last result of each entry. **Belongs to** is the service the entry stands under on the Status page.

When a system does not answer, it gives no values either. The page then says so and names the reason.

## A container may be off

Some containers run only at night or only when needed. Switch on **May be off**. When it is stopped it stays green and says "off, as intended". When it is broken for another reason, you still learn of it. For a stopped container, the first step under "What you can do" leads straight here, to its row.

## Do not watch something

Switch off **Watch**. The entry disappears from the Status page. **Watch this system** switches off a whole system.

## Put an entry with the right service

DomusVigil assigns containers by itself, by their image and their compose project. An app it does not know is named after its image; while it looks for newer versions, it asks the registry once how the name is written. A database stays with the app of its project, as long as there is only one. If that does not fit, choose another service under **Belongs to**, or **A service of its own**.

A connection that CustosHome no longer names, because you removed it or took away the right to read it, disappears after three checks. If it comes back, so do its notes.

With two connections of the same kind, such as an old and a new Home Assistant, a container goes to the one you still watch. If DomusVigil cannot tell, the page of the container asks you. Notes and marks stay when you put things together.

## Limits for values

When a system has values, such as storage used, they stand right below the entry they belong to. **Normal from** and **Normal up to** decide when a value becomes noticeable, in the unit beside the field. An empty field takes the usual limit, shown in it in grey. For a duration, such as the uptime, it is hours. Your limits also stand on the Status page, at the value under **Normal**.

A value that is yes or no has one choice instead, **Normal is**. When something is meant to stay off, choose **No**, and DomusVigil reports it as soon as it is on.

## Jump straight into the system

The name of a value is a link, here and on its page, and an entry shows **Open in …**. CustosHome says the address for it. If it does not know it, or you open the system at another one in the browser, enter it at the bottom under **Address in the browser**, such as `https://homeassistant.example.org`. What you enter counts first. Without an address there are no links, and monitoring works all the same.

- **Home Assistant:** “Devices not reachable” counts devices of which everything is missing. Which ones they are stands on the Status page beside the value, each with a link to its page. This needs the Home Assistant package 0.9.0 or newer in CustosHome. “Entities not reachable” opens the list of entities, filtered by “unavailable”. These are not devices: most devices have several entities, and often only one of them is missing. The list has more rows than DomusVigil shows, because CustosHome counts only some of the entities. Updates, repairs and integrations open their own page. Integrations that do not load are marked there; Home Assistant has no filter for them.
- **GitHub:** The links work without an address, so the field is missing there. They lead to the Dependabot alerts, pull requests and issues of the repository.
- **Other systems** open their start page.

## How often DomusVigil looks

Under **Workbench → Settings → Checks** you set the minutes between two checks, from 1 to 60. The usual is 5. Each check writes a line into the log of CustosHome.

## When DomusVigil looks for newer versions

Under **Workbench → Settings → Version check** you choose whether DomusVigil looks for newer versions on the internet, and when: every 6 or 12 hours, daily, weekly, or only by hand. The time is meant in the time zone shown below it. An image that is new or was updated is looked up with the next check, and a source that gave no answer is asked again after an hour; neither happens with "only by hand".

**Search now** asks everything at once. The protocol shows while it runs which address is asked, what it answers and what came out. It stays until the next search or a restart of DomusVigil.

**Sources that are asked** shows beforehand whom the next search asks, about which image and for which entry, and what came out last time.
