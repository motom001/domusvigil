# New versions

**English** · [Deutsch](versions.de.md)

**New versions** lists every service for which there is something newer. The table shows what is running and what is newer; **What is new** leads to the changes where they are known.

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

## How DomusVigil knows

- **From the system itself,** when it reports its updates.
- **From the internet,** for containers: once a day DomusVigil asks the registry of the image or GitHub.

For a tag such as `latest` it compares the image behind it; for a fixed version such as `2026.12.2` it looks for a higher one.

Those it asks learn which images are asked about and see the address of your internet connection. If you do not want that, switch it off under **Workbench → Monitoring → How often and what**. These containers then say "not looked up".
