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

Apps of the family, such as DomusVigil itself, say who they are in the [labels of their container](https://github.com/motom001/basis-app/blob/main/docs/guides/container-labels.md). A new one appears by itself under **Own apps**, with its name. This needs version 0.12.0 or newer of the Docker package in CustosHome; without labels everything stays as described above. Two installations of such an app, for example a test beside the real one, are two services with their compose project behind the name. Which of them a connection of CustosHome belongs to, you choose under **Belongs to**. For a name of its own, set the label `org.opencontainers.image.title` in the compose file.

A connection that CustosHome no longer names, because you removed it or took away the right to read it, disappears after three checks. If it comes back, so do its notes.

With two connections of the same kind, such as an old and a new Home Assistant, a container goes to the one you still watch. If DomusVigil cannot tell, the page of the container asks you. Notes and marks stay when you put things together.

## Limits for values

When a system has values, such as storage used, they stand right below the entry they belong to. **Normal from** and **Normal up to** decide when a value becomes noticeable, in the unit beside the field. An empty field takes the usual limit, shown in it in grey. For a duration, such as the uptime, it is hours. Your limits also stand on the Status page, at the value under **Normal**.

A value that is yes or no has one choice instead, **Normal is**. When something is meant to stay off, choose **No**, and DomusVigil reports it as soon as it is on.

## Jump straight into the system

The arrow ↗ beside the name of a value leads straight there, here and on its page, and an entry shows **Open in …**. CustosHome says the address for it. If it does not know it, or you open the system at another one in the browser, enter it at the bottom under **Address in the browser**, such as `https://homeassistant.example.org`. What you enter counts first. Without an address there are no links, and monitoring works all the same.

- **Home Assistant:** “Devices not reachable” counts devices of which everything is missing. Which ones they are stands on the Status page beside the value, each with a link to its page. This needs the Home Assistant package 0.9.0 or newer in CustosHome. “Entities not reachable” opens the list of entities, filtered by “unavailable”. These are not devices: most devices have several entities, and often only one of them is missing. The list has more rows than DomusVigil shows, because CustosHome counts only some of the entities. Updates, repairs and integrations open their own page. Integrations that do not load are marked there; Home Assistant has no filter for them.
- **GitHub:** The links work without an address, so the field is missing there. They lead to the Dependabot alerts, code scanning findings, pull requests and issues of the repository. Code scanning findings need the GitHub package 0.7.0 or newer in CustosHome, secret scanning alerts and reported vulnerabilities 0.8.0. For secret scanning alerts the token also needs the right “Secret scanning alerts: read”. Without code scanning or secret scanning, the page of the repository says that nothing is known about it.
- **Other systems** open their start page.

## How often DomusVigil looks

Under **Workbench → Settings → Status check** you set how often DomusVigil asks CustosHome how your home is doing: from every minute to once a day. The usual is every 5 minutes. Each status check writes a line into the log of CustosHome.

Between two checks DomusVigil notices nothing. With one a day, a fault can go unnoticed for up to 24 hours. When something new turns up, it looks again after a minute all the same. Every version check by plan begins with a status check, too.

## When DomusVigil looks for newer versions

Under **Workbench → Settings → Version check** you choose whether DomusVigil looks for newer versions on the internet, and when: every 6 or 12 hours, daily, weekly, or only by hand. The time is meant in the time zone shown below it. An image that is new or was updated is looked up with the next status check, and after a failure DomusVigil asks again with the first status check after an hour; neither happens with "only by hand".

**Search now** asks everything at once. The protocol, which you can open, shows while it runs which address is asked, what it answers and what came out. It stays until the next search or a restart of DomusVigil.

**Who is asked** has one line for each address, such as `ghcr.io`. Without opening it you see how many entries are asked about there, when last, and whether something is newer or failed. Open it, and each entry says what is asked, what for and what came out, and below that every address DomusVigil called for it last time.

When a server does not answer or reports a brief fault (502, 503 or 504), DomusVigil tries up to three times, after 2 and after another 8 seconds; the protocol shows every try. If the third one fails too, it asks that server only once per question for the rest of the search, until it answers again. It does not repeat a question when a limit is reached, so as not to use up even more of it.

GitHub answers only 60 questions an hour without an account. When that limit is reached, the entry says so, and DomusVigil tries again later. What it found out before stays until then.
