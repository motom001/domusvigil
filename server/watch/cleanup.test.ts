import { SILENT } from "@basis-app/workbench/server";
import type { CleanupRun } from "../../shared/watch.ts";
import { createCleanups } from "./cleanup.ts";
import { custosHands } from "./hands.ts";

const PLACE = "watch.cleanups";
const DOCKER = { package: "docker", connection: null, name: "Docker" };
const idOf = (n: number) => n.toString(16).padStart(64, "0");

interface Image {
  id: string;
  tags: string[];
  used_by: string[];
}
const image = (n: number, tags: string[] = [], used_by: string[] = []): Image => ({
  id: idOf(n),
  tags,
  used_by,
});

/** CustosHome with Docker behind it. Time passes only while somebody waits. */
function setUp(images: Image[]) {
  let now = Date.UTC(2027, 0, 1, 12);
  const world = {
    images,
    locked: [] as string[],
    jobs: [] as unknown[],
    /** What happens to a call; without it the images go. */
    answers: [] as ((ids: string[]) => Response | Error | null)[],
    calls: [] as string[][],
    /** With plans: what was handed in, and which calls came with one. */
    plans: false,
    denies: false,
    proposed: [] as { purpose: string; steps: { input: { images: string[] } }[] }[],
    named: [] as (string | null)[],
    done: 0,
  };
  const TOOLS = ["images.list", "images.remove", "updates.list"];
  const remove = (ids: string[]) => {
    const isFree = (one: Image) => !one.used_by.length && one.tags.length < 2;
    const gone = world.images.filter((one) => ids.includes(one.id) && isFree(one));
    world.images = world.images.filter((one) => !gone.includes(one));
    const kept = ids.filter((id) => !gone.some((one) => one.id === id));
    return {
      removed: gone.map(({ id }) => ({ id })),
      kept: kept.map((id) => ({ id, reason: "used by web" })),
    };
  };
  const fetcher = (async (input: string, init: RequestInit = {}) => {
    const path = new URL(input).pathname.replace("/rest/v1", "");
    if (path === "/openapi.json")
      return Response.json({
        paths: Object.fromEntries(
          [
            ...TOOLS.map((tool) => `docker.${tool}`),
            ...(world.plans ? ["propose", "status", "done"] : []).map(
              (one) => `custoshome.plan.${one}`,
            ),
          ]
            .filter((tool) => !world.locked.includes(tool.replace("docker.", "")))
            .map((tool) => [
              `/${tool.replaceAll(".", "/")}`,
              { post: { "x-tool": tool, "x-decision": "confirm" } },
            ]),
        ),
      });
    if (path.endsWith("/updates/list"))
      return Response.json({ text: "", data: { jobs: world.jobs, kept: [] } });
    if (path.endsWith("/images/list"))
      return Response.json({
        text: world.images
          .map(({ id }) => `- <none> from ghcr.io/example/web, id ${id.slice(0, 12)}, 5 MB`)
          .join("\n"),
        data: { images: world.images.map((one) => ({ ...one, size_bytes: 5e6, created: null })) },
      });
    if (path === "/custoshome/plan/propose") {
      world.proposed.push(JSON.parse(String(init.body)) as (typeof world.proposed)[number]);
      return world.denies
        ? Response.json({ error: "no", code: "person" }, { status: 403 })
        : Response.json({ text: "", data: { plan: "plan_1", state: "open" } });
    }
    if (path === "/custoshome/plan/done") {
      world.done += 1;
      return Response.json({ text: "" });
    }
    world.named.push(new Headers(init.headers).get("plan"));
    const { images: ids } = JSON.parse(String(init.body)) as { images: string[] };
    world.calls.push(ids);
    const answer = world.answers.shift()?.(ids);
    if (answer instanceof Error) throw answer;
    if (answer) return answer;
    const data = remove(ids);
    return Response.json({ text: "", data, ...(data.removed.length ? {} : { failed: true }) });
  }) as unknown as typeof fetch;

  const kept = new Map<string, unknown>();
  const seen: CleanupRun[] = [];
  const store = {
    get: async (name: string) => kept.get(name) ?? null,
    set: async (name: string, value: unknown) => {
      const copy = JSON.parse(JSON.stringify(value)) as CleanupRun[];
      kept.set(name, copy);
      if (copy[0]) seen.push(copy[0]);
    },
  };
  let isUpdating = false;
  const make = () =>
    createCleanups({
      store: store as never,
      logger: SILENT,
      clock: () => now,
      sleep: async (ms) => {
        now += ms;
      },
      others: () => isUpdating,
      ended: () => {},
    });
  const hands = () => custosHands({ url: "https://home.example.org", key: "k", fetch: fetcher });
  const cleanups = make();
  const start = (chosen: readonly Image[]) =>
    cleanups.start(
      PLACE,
      "unused",
      { hands: hands(), docker: DOCKER },
      { chosen: chosen.map(({ id, tags }) => ({ id, tags })), by: "Sam" },
    );
  const result = async (of = cleanups) => {
    await of.idle();
    return (await of.runs(PLACE))[0];
  };
  return {
    world,
    remove,
    cleanups,
    make,
    hands,
    start,
    result,
    seen,
    kept,
    update: () => {
      isUpdating = true;
    },
  };
}
const waiting = () =>
  Response.json({ status: "waiting", url: "https://home.example.org/ask/1" }, { status: 202 });

describe("removing unused images", () => {
  it("offers only what no container uses, and names where an old version came from", async () => {
    const all = [image(1), image(2, ["web:1"], ["web"]), image(3, ["web:0", "web:old"])];
    const { cleanups, hands } = setUp(all);
    const plan = await cleanups.plan(hands(), DOCKER);
    expect(plan.block).toBeUndefined();
    expect(plan.images).toMatchObject([
      { id: idOf(1), name: "ghcr.io/example/web", tags: [] },
      { id: idOf(3), name: "web:0, web:old", stays: true },
    ]);
  });

  it("removes exactly what was chosen, with one question", async () => {
    const all = [image(1), image(2), image(3, ["web:1"])];
    const { world, start, result, seen } = setUp(all);
    world.answers = [waiting, waiting];
    expect(await start(all.slice(0, 2))).toBe(true);
    const run = await result();
    expect(run).toMatchObject({ chosen: 2, removed: 2, size: 10e6, kept: [], by: "Sam" });
    expect(run).not.toHaveProperty("failed");
    expect(run).not.toHaveProperty("asked");
    // Nothing of what only the server needs goes to the page.
    expect(run).not.toHaveProperty("left");
    expect(seen.some(({ url }) => url === "https://home.example.org/ask/1")).toBe(true);
    // The same call every time, so that CustosHome goes on with the same question.
    expect(new Set(world.calls.map(String)).size).toBe(1);
    expect(world.images.map(({ id }) => id)).toEqual([idOf(3)]);
  });

  it("leaves what is used or has other tags by the time it begins", async () => {
    const all = [image(1), image(2), image(3)];
    const { world, start, result, hands, cleanups } = setUp(all);
    world.images = [image(1), image(2, ["web:2"]), image(3, [], ["web"])];
    expect((await cleanups.plan(hands(), DOCKER)).images).toHaveLength(2);
    await start(all);
    expect(await result()).toMatchObject({ chosen: 1, removed: 1 });
    expect(world.calls).toEqual([[idOf(1)]]);
  });

  it("says what CustosHome kept, and why", async () => {
    const all = [image(1), image(2)];
    const { world, start, result, remove } = setUp(all);
    world.answers = [
      (ids) => {
        // A container took it while the person was asked.
        world.images = [image(1), image(2, [], ["web"])];
        return Response.json({ text: "", data: remove(ids) });
      },
    ];
    await start(all);
    const run = await result();
    expect(run).toMatchObject({ removed: 1, kept: [{ why: "said", says: "used by web" }] });
  });

  it("asks once per 100 images and goes on with what one call did not reach", async () => {
    const all = Array.from({ length: 101 }, (_, i) => image(i + 1));
    const { world, start, result, remove } = setUp(all);
    world.answers = [
      (ids) => {
        const data = remove(ids.slice(0, 60));
        const kept = ids.slice(60).map((id) => ({ id, reason: "not reached in this call" }));
        return Response.json({ text: "", data: { ...data, kept } });
      },
    ];
    await start(all);
    expect(await result()).toMatchObject({ chosen: 101, removed: 101, kept: [] });
    expect(world.calls.map((ids) => ids.length)).toEqual([100, 41]);
  });

  it("asks once for more than 100 with a plan, and repeats its very calls", async () => {
    const all = Array.from({ length: 101 }, (_, i) => image(i + 1));
    const { world, start, result, remove } = setUp(all);
    world.plans = true;
    world.answers = [
      (ids) => {
        const data = remove(ids.slice(0, 60));
        const kept = ids.slice(60).map((id) => ({ id, reason: "not reached in this call" }));
        return Response.json({ text: "", data: { ...data, kept } });
      },
      (ids) => {
        const kept = ids.slice(0, 60).map((id) => ({ id, reason: "no image with this id" }));
        return Response.json({ text: "", data: { ...remove(ids.slice(60)), kept } });
      },
    ];
    await start(all);
    const run = await result();
    expect(run).toMatchObject({ chosen: 101, removed: 101, kept: [] });
    expect(run).not.toHaveProperty("plan");
    expect(world.proposed).toHaveLength(1);
    const [plan] = world.proposed;
    expect(plan?.purpose).toBe("Remove 101 unused images, 505 MB: ghcr.io/example/web");
    const [first, second] = plan?.steps.map(({ input }) => input.images) ?? [];
    expect(world.calls).toEqual([first, first, second]);
    expect(new Set(world.named)).toEqual(new Set(["plan_1"]));
    expect(world.done).toBe(1);
  });

  it("names no image that got a tag since the plan, and asks for the rest by itself", async () => {
    const all = [image(1), image(2)];
    const { world, start, result, remove } = setUp(all);
    world.plans = true;
    world.answers = [
      (ids) => {
        const data = remove([ids[0] ?? ""]);
        // Somebody tags the other one before the next call.
        world.images = [image(2, ["web:2"]), image(3)];
        const kept = [{ id: ids[1], reason: "not reached in this call" }];
        return Response.json({ text: "", data: { ...data, kept } });
      },
    ];
    await start(all);
    expect(await result()).toMatchObject({ removed: 1, kept: [{ why: "changed" }] });
    expect(world.calls).toHaveLength(1);
  });

  it("removes nothing after a no to the plan", async () => {
    const { world, start, result } = setUp([image(1)]);
    world.plans = true;
    world.denies = true;
    await start([image(1)]);
    expect(await result()).toMatchObject({ removed: 0, failed: { why: "denied" } });
    expect(world.calls).toEqual([]);
  });

  it("removes nothing after a no, without an answer, or without the right", async () => {
    const no = setUp([image(1)]);
    no.world.answers = [() => Response.json({ error: "no", code: "person" }, { status: 403 })];
    await no.start([image(1)]);
    expect(await no.result()).toMatchObject({ removed: 0, failed: { why: "denied" } });

    const silent = setUp([image(1)]);
    silent.world.answers = Array.from({ length: 2000 }, () => waiting);
    await silent.start([image(1)]);
    expect(await silent.result()).toMatchObject({ removed: 0, failed: { why: "unanswered" } });

    const locked = setUp([image(1)]);
    locked.world.answers = [() => Response.json({ error: "No such tool" }, { status: 404 })];
    await locked.start([image(1)]);
    expect((await locked.result())?.failed).toMatchObject({
      why: "forbidden",
      tool: "docker.images.remove",
    });
    for (const { world } of [no, silent, locked]) expect(world.images).toHaveLength(1);
  });

  it("finds out what happened when the answer gets lost", async () => {
    const all = [image(1), image(2)];
    const { world, start, result, remove } = setUp(all);
    world.answers = [
      () => new TypeError("not reached at all"),
      (ids) => {
        remove(ids);
        return new TypeError("gone on the way back");
      },
    ];
    await start(all);
    expect(await result()).toMatchObject({ removed: 2, kept: [] });
    expect(world.calls).toHaveLength(2);
  });

  it("does not begin while an update runs, here or in CustosHome", async () => {
    const here = setUp([image(1)]);
    here.update();
    expect(await here.start([image(1)])).toBe(false);
    const there = setUp([image(1)]);
    there.world.jobs = [{ id: 1, step: "pull", state: "running" }];
    expect((await there.cleanups.plan(there.hands(), DOCKER)).block).toBe("busy");
    expect(await there.start([image(1)])).toBe(false);
    expect([...here.world.calls, ...there.world.calls]).toEqual([]);
  });

  it("names the right that is missing", async () => {
    const { world, cleanups, hands } = setUp([image(1)]);
    world.locked = ["images.remove", "updates.list"];
    expect(await cleanups.plan(hands(), DOCKER)).toEqual({
      block: "rights",
      missing: ["docker.images.remove"],
      images: [],
    });
    // Removing needs no right to update.
    world.locked = ["updates.list"];
    expect((await cleanups.plan(hands(), DOCKER)).block).toBeUndefined();
  });

  it("goes on after a start of DomusVigil, and counts what went meanwhile", async () => {
    const { world, make, hands, kept, result } = setUp([image(2)]);
    const left = [1, 2].map((n) => ({ id: idOf(n), tags: [], name: "web", size: 5e6, sent: true }));
    const run = { id: "unused", by: "Sam", from: "2027-01-01T11:59:00Z", chosen: 2, removed: 0 };
    kept.set(PLACE, [{ ...run, size: 0, kept: [], docker: DOCKER, left }]);
    const anew = make();
    await anew.resume(PLACE, hands());
    expect(await result(anew)).toMatchObject({ removed: 2, size: 10e6, kept: [] });
    expect(world.calls).toEqual([[idOf(2)]]);
    expect(await anew.seen(PLACE, "unused")).toBe(true);
    expect(await anew.runs(PLACE)).toEqual([]);
  });
});
