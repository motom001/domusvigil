/**
 * The start inside the container: as root only long enough to hand the data folder to the unprivileged
 * user, then root is dropped for good and the app is loaded. When the folder cannot be written, the
 * app's own address explains it instead of the container ending again and again.
 */
import { startContainer } from "@basis-app/server";
import { APP } from "../shared/app.ts";
import { dataDir, port } from "./settings.ts";

await startContainer({ app: APP.name, dir: dataDir, port });
await import("./main.ts");
