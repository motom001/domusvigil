# New versions

**English** · [Deutsch](versions.de.md)

**New versions** lists every service for which there is something newer. The table shows what is running and what is newer; Below it says how DomusVigil knows; **What is new** leads to the release of just that version where DomusVigil finds it on GitHub, otherwise to the place the image comes from.

![A new version for Home Assistant](images/versions-en.webp)

## Install an update

DomusVigil installs nothing, not even by itself. The running version goes on working, so you have time.

1. Read what changes.
2. Make a backup.
3. Install the update: in the system itself, or for a container by loading the new image and creating the container again. With Docker Compose, in the folder of the project:

   ```sh
   docker compose pull
   docker compose up -d
   ```

   If your compose file names a fixed version, change it there first.

## Skip a version

If a new version does not interest you, choose **Skip**. The service then leaves **New versions**, and the next version is shown again. Without a number, DomusVigil goes by the image: as soon as there is another one, you hear about it. **Show again** on the page of the service takes it back. Only accounts that may manage can skip.

## How DomusVigil knows

- **From the system itself,** when it reports its updates.
- **From the internet,** for containers: daily, unless you [choose otherwise](monitoring.md), DomusVigil asks the registry of the image or GitHub.

For a tag such as `latest` it compares the image behind it; for a fixed version such as `2026.12.2` it looks for a higher one. That is why a newer version can be known although nobody names its number.

The numbers come from the image itself or from the list of tags on Docker Hub, the changes from the releases on GitHub.

Those it asks learn which images are asked about and see the address of your internet connection. If you do not want that, switch it off under **Workbench → Monitoring → How often and what**. These containers then say that the search is switched off.
