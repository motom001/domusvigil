# New versions

**English** · [Deutsch](versions.de.md)

**New versions** lists every service for which there is something newer. The table shows what is running and what is newer; Below it says how DomusVigil knows; **What is new** leads to the release of just that version where DomusVigil finds it on GitHub, otherwise to the place the image comes from.

![A new version for Home Assistant](images/versions-en.webp)

## Install an update

DomusVigil installs nothing by itself. The running version goes on working, so you have time.

For a container choose **Update**, beside **Skip**. A window tells you what to know before, and begins only when you say so:

- **The version.** If your compose file names a fixed version, you choose where to go, also to one in between. With a tag such as `latest` it is always the newest.
- **What changes**, and how long the service is away.
- **Your backup.** DomusVigil makes none. It asks you to confirm that you have one, or go on without one on purpose. Where the service reports its last backup, the window shows when that was.

Then you see every step: load the new version, change over, look whether the service runs, remove the old container. With a fixed version DomusVigil changes it in the compose file too, or shows you the line to change. If CustosHome asks you first, the page says so and goes on after your answer. It asks once for all steps together, also for the way back; only a change of the compose file is asked by itself.

If the new container does not stay up, the old one comes back by itself. If it runs but DomusVigil cannot tell whether the service works, the old container stays and you decide: look again, keep the new version or bring the old one back. **Data the new version has changed do not come back with the old container**; only a backup does that.

Only accounts that may manage can update. CustosHome has to allow it first: [Allow updates](../deploy.md#allow-updates).

### What you update yourself

DomusVigil does not update itself, CustosHome or your reverse proxy: if one of them fails, nobody is left to bring the old version back. A container that does not run, runs several times or is pinned to a digest stays with you too, and so does every system that is no container.

1. Read what changes.
2. Make a backup.
3. Install the update in the system itself. For a container with Docker Compose, in the folder of the project:

   ```sh
   docker compose pull
   docker compose up -d
   ```

   If your compose file names a fixed version, change it there first.

## Remove unused images

Every update leaves the old image behind. The page of Docker counts them under **Images no container uses**; choose **Clean up** there. A window lists them, and nothing happens before you confirm:

- **Without a tag** are old versions left behind by updates. They are chosen already, by where they came from; you can keep single ones.
- **With a tag** are images you may have kept on purpose. You choose those yourself. One with several tags stays, because Docker removes it only by force.

**Removed images do not come back.** One with a tag can usually be loaded again, an old version without a tag perhaps not. Less gets free than the sizes add up to, because images share parts.

CustosHome asks you once for all of them. Right before, DomusVigil looks again: what a container uses by now, running or stopped, stays. While an update runs nothing is removed, and the other way round. Afterwards the page says how many are gone and what stayed, and the log has it too.

Only accounts that may manage can do this, and CustosHome has to [allow it](../deploy.md#allow-removing-images) first.

## Skip a version

If a new version does not interest you, choose **Skip**. The service then leaves **New versions**, and the next version is shown again. Without a number, DomusVigil goes by the image: as soon as there is another one, you hear about it. **Show again** on the page of the service takes it back. Only accounts that may manage can skip.

## How DomusVigil knows

- **From the system itself,** when it reports its updates.
- **From the internet,** for containers: daily, unless you [choose otherwise](monitoring.md), DomusVigil asks the registry of the image or GitHub.

For a tag such as `latest` it compares the image behind it; for a fixed version such as `2026.12.2` it looks for a higher one. That is why a newer version can be known although nobody names its number.

The numbers come from the image itself or from the list of tags on Docker Hub, the changes from the releases on GitHub.

Those it asks learn which images are asked about and see the address of your internet connection. If you do not want that, switch it off under **Workbench → Settings → Version check**. These containers then say that the search is switched off.
