import { SILENT } from "@basis-app/workbench/server";
import type { UpdateRun } from "../../shared/watch.ts";
import { versionPlace } from "./compose.ts";
import { type Hands, custosHands } from "./hands.ts";
import { type Answer, type Home, type Item, keyOf } from "./home.ts";
import type { Found } from "./newest.ts";
import { type Candidate, createUpdates } from "./updates.ts";

const PLACE = "watch.updates";
const DOCKER = { package: "docker", connection: "nas", name: "Docker" };
const JELLYFIN = { package: "jellyfin", connection: null, name: "Jellyfin" };
const COMPOSE = `services:
  web:
    image: example/web:1.2.0 # pinned
    environment:
      PASSWORD: (hidden)
  worker:
    image: example/web:1.2.0
`;
const container = (image: string, tag: string | null, more: Partial<Item> = {}): Item => ({
  id: "docker:media/web",
  name: "media-web-1",
  kind: "container",
  status: "ok",
  reasons: [],
  version: null,
  image: { name: image, tag, digest: "sha256:0a" },
  lookup: { from: "image", image: `docker.io/${image}`, tag },
  source: DOCKER,
  ...more,
});
const app: Item = {
  id: "jellyfin:server",
  name: "Jellyfin",
  kind: "app",
  status: "ok",
  reasons: [],
  version: "1.0.0",
  source: JELLYFIN,
};
const NEWER: Found = { digest: "sha256:0b", version: "1.1.0" };

type Policy = "allow" | "ask" | "deny" | "silent";

/** CustosHome as its REST API answers, with Docker behind it. Time passes only while somebody waits. */
function fake() {
  let now = Date.UTC(2026, 0, 1, 12);
  const world = {
    policy: {} as Record<string, Policy>,
    /** Tools the key may not use. */
    locked: [] as string[],
    /** Tools it lists as allowed and turns down when they are called, as a package locks them. */
    closed: [] as string[],
    /** How the new container is doing, by its age in seconds. */
    status: (age: number): [string, string] => ["running", `Up ${String(age)} seconds (healthy)`],
    refuses: {} as Record<string, string>,
    fails: {} as Record<string, string>,
    /** CustosHome gives no answer until then. */
    awayUntil: 0,
    apps: () => [app] as readonly Item[],
    file: COMPOSE,
    fileAt: "media/compose.yaml",
    kept: false,
    jobs: [] as { id: number; step: string; state: string; says: string; started: string }[],
    calls: [] as string[],
    bodies: [] as unknown[],
    /** Does it take plans, and how does the person answer them? */
    plans: null as Policy | null,
    /** So long a plan lasts after its last call. */
    planMs: 15 * 60_000,
    proposed: [] as { purpose: string; steps: { tool: string; input: unknown; when?: string }[] }[],
    ended: [] as string[],
  };
  let plan: { id: string; state: "waiting" | "open" | "over"; until: number } | null = null;
  const askPlan = (): Response => {
    const id = plan?.id ?? "";
    if (world.plans === "deny") {
      plan = null;
      return answer({ error: "no", code: "person", data: { plan: id, state: "denied" } }, 403);
    }
    now += 40_000;
    if (world.plans === "silent" || (plan && now < plan.until))
      return answer(
        {
          status: "waiting",
          url: "https://home.example.org/ask/2",
          data: { plan: id, state: "waiting" },
        },
        202,
      );
    plan = { id, state: "open", until: now + world.planMs };
    return say({ plan: id, state: "open" });
  };
  const OVER = () => answer({ error: "No such plan is open.", code: "plan-over" }, 409);
  let since = 0;
  let waiting: { step: string; until: number } | null = null;
  const STEPS: Record<string, string> = {
    "images/pull": "pull",
    "containers/replace": "replace",
    "containers/restore": "restore",
    "containers/forget": "forget",
  };
  const paths: Record<string, string> = {
    "/docker/@nas/updates/list": "docker.updates.list",
    "/docker/@nas/projects/list": "docker.projects.list",
    ...Object.fromEntries(
      Object.keys(STEPS).map((p) => [`/docker/@nas/${p}`, `docker.${p.replace("/", ".")}`]),
    ),
    "/storage/files/read": "storage.files.read",
    "/storage/files/edit": "storage.files.edit",
  };
  const PLANS = ["propose", "status", "done"].map((one) => [
    `/custoshome/plan/${one}`,
    `custoshome.plan.${one}`,
  ]);
  const iso = () => new Date(now).toISOString();
  const answer = (body: unknown, status = 200) => Response.json(body, { status });
  const say = (data: unknown, text = "") => answer({ text, data });

  const decide = (what: string): Response | null => {
    const policy = world.policy[what] ?? "allow";
    if (policy === "allow") return null;
    if (policy === "deny") return answer({ error: "no", code: "person" }, 403);
    if (!waiting || waiting.step !== what) waiting = { step: what, until: now + 90_000 };
    if (policy === "ask" && now >= waiting.until) {
      waiting = null;
      return null;
    }
    now += 40_000;
    return answer({ status: "waiting", url: "https://home.example.org/ask/1" }, 202);
  };

  const fetcher = (async (input: string, init: RequestInit = {}) => {
    const url = new URL(input);
    const path = url.pathname.replace("/rest/v1", "");
    if (now < world.awayUntil) throw new TypeError("no answer");
    if (path === "/openapi.json")
      return answer({
        paths: Object.fromEntries(
          [...Object.entries(paths), ...(world.plans ? PLANS : [])]
            .filter(([, tool = ""]) => !world.locked.includes(tool))
            .map(([p = "", tool = ""]) => [
              p,
              {
                post: {
                  "x-tool": tool,
                  "x-rights": p.includes("@nas") ? tool.replace("docker.", "docker.@nas.") : tool,
                  "x-decision": tool === "docker.containers.forget" ? "confirm" : "allow",
                  ...(p.includes("@nas") ? { "x-instance": { id: "nas", name: "NAS" } } : {}),
                },
              },
            ]),
        ),
      });
    if (path === "/custoshome/plan/propose") {
      world.proposed.push(JSON.parse(String(init.body)) as (typeof world.proposed)[number]);
      plan ??= { id: "plan_1", state: "waiting", until: now + 90_000 };
      return askPlan();
    }
    if (path === "/custoshome/plan/status") return plan?.state === "waiting" ? askPlan() : OVER();
    if (path === "/custoshome/plan/done") {
      world.ended.push((JSON.parse(String(init.body)) as { plan: string }).plan);
      plan = null;
      return say({});
    }
    const named = new Headers(init.headers).get("plan");
    if (named) {
      if (plan?.id !== named || plan.state !== "open" || now > plan.until) return OVER();
      plan.until = now + world.planMs;
    }
    if (path.endsWith("/updates/list")) {
      const age = Math.round((now - since) / 1000);
      const [state, status] = world.status(age);
      for (const job of world.jobs)
        if (job.state === "running" && now - Date.parse(job.started) >= 4000) {
          const why = world.fails[job.step];
          job.state = why ? "failed" : "done";
          job.says = why ?? "done";
          if (!why && job.step === "replace") {
            world.kept = true;
            since = now;
          } else if (!why && job.step !== "pull") world.kept = false;
        }
      return say({
        jobs: world.jobs.map((job) => ({ ...job, container: "media-web-1" })),
        kept: world.kept ? [{ container: "media-web-1", state, status }] : [],
      });
    }
    if (path.endsWith("/projects/list"))
      return say({
        projects: [
          {
            compose_files: ["/volume1/apps/media/compose.yaml"],
            containers: [{ name: "media-web-1" }],
          },
        ],
      });
    if (path.endsWith("/files/read"))
      return url.searchParams.get("path") === world.fileAt
        ? say({ path: world.fileAt, cut: false, version: "v1" }, world.file)
        : answer({ error: "not there" }, 404);
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    const step = path.endsWith("/files/edit")
      ? "edit"
      : (STEPS[path.replace("/docker/@nas/", "")] ?? "");
    if (world.closed.includes(paths[path] ?? ""))
      return answer({ error: "No such tool, or you may not use it.", code: "not-found" }, 404);
    // A plan allows the very calls that were handed in, nothing else.
    const isPlanned =
      named !== null &&
      world.proposed
        .at(-1)
        ?.steps.some(
          ({ tool, input: given }) =>
            tool === (paths[path] ?? "").replace("docker.", "docker.@nas.") &&
            JSON.stringify(given) === JSON.stringify(body),
        );
    if (named && !isPlanned) throw new Error(`not in the plan: ${step}`);
    const held = isPlanned ? null : decide(step);
    if (held) return held;
    world.calls.push(step);
    world.bodies.push(body);
    const refused = world.refuses[step];
    if (refused) return answer({ text: refused, failed: true });
    if (step === "edit") {
      const [one] = body.edits as { old: string; new: string }[];
      world.file = world.file.replace(one?.old ?? "", one?.new ?? "");
      return say({});
    }
    const id = world.jobs.length + 1;
    world.jobs.push({ id, step, state: "running", says: "3 of 9 layers are here", started: iso() });
    return say({ job: id });
  }) as unknown as typeof fetch;

  const home: Home = {
    ask: async () =>
      ({ items: world.apps(), sensors: [], sources: [], failed: [] }) satisfies Answer,
    help: async () => [],
  };
  return {
    world,
    home,
    fetcher,
    hands: (): Hands => custosHands({ url: "https://home.example.org", key: "k", fetch: fetcher }),
    clock: () => now,
    sleep: async (ms: number) => {
      now += ms;
    },
  };
}

function setUp() {
  const custos = fake();
  const kept = new Map<string, unknown>();
  const seen: UpdateRun[] = [];
  const store = {
    get: async <T>(name: string) => (kept.get(name) ?? null) as T | null,
    set: async (name: string, value: unknown) => {
      const copy = JSON.parse(JSON.stringify(value)) as UpdateRun[];
      kept.set(name, copy);
      if (copy[0]) seen.push(copy[0]);
    },
  };
  const make = () =>
    createUpdates({
      store: store as never,
      logger: SILENT,
      clock: custos.clock,
      sleep: custos.sleep,
      ended: () => {},
    });
  const updates = make();
  const through = () => ({ hands: custos.hands(), home: custos.home });
  const candidate = (item: Item, found: Found, more: Partial<Candidate> = {}): Candidate => ({
    key: keyOf(item),
    item,
    found,
    others: [],
    apps: [],
    sensors: [],
    name: "Web",
    ...more,
  });
  const run = async (of = updates) => {
    await of.idle();
    return (await of.runs(PLACE))[0];
  };
  const update = async (item: Item, found: Found, tag: string, more?: Partial<Candidate>) => {
    const begun = await updates.start(PLACE, through(), candidate(item, found, more), {
      tag,
      by: "Sam",
    });
    expect(begun).toBe(true);
    return run();
  };
  const states = (one: UpdateRun | undefined) =>
    one?.steps.map(({ what, state, why }) => [what, state, ...(why ? [why] : [])].join(" "));
  return { ...custos, updates, make, through, candidate, run, update, states, seen, kept };
}

describe("an update", () => {
  const moving = container("example/web", "latest");
  const fixed = container("example/web", "1.2.0");
  const higher: Found = { version: "1.3.0", higher: ["1.3.0", "1.2.1"] };

  it("loads, moves over, looks whether it runs, and removes the old container", async () => {
    const { world, update, states, seen } = setUp();
    const run = await update(moving, NEWER, "latest");
    expect(run).toMatchObject({ end: "done", before: "", after: "1.1.0", by: "Sam" });
    expect(states(run)).toEqual(["pull done", "replace done", "check done", "forget done"]);
    expect(world.calls).toEqual(["pull", "replace", "forget"]);
    // A moving tag stays as it is.
    expect(world.bodies[0]).toEqual({ container: "media-web-1" });
    expect(seen.some(({ steps }) => steps[0]?.count === 3 && steps[0].total === 9)).toBe(true);
    // Nothing of what only the server needs goes to the page.
    expect(Object.keys(run ?? {})).not.toContain("source");
  });

  it("waits while CustosHome asks the person, and shows where to answer", async () => {
    const { world, update, seen } = setUp();
    world.policy = { pull: "ask", replace: "ask" };
    expect(await update(moving, NEWER, "latest")).toMatchObject({ end: "done" });
    const asked = seen.flatMap(({ steps }) => steps.filter((step) => step.state === "asked"));
    expect(new Set(asked.map((step) => step.what))).toEqual(new Set(["pull", "replace", "forget"]));
    expect(asked[0]?.url).toBe("https://home.example.org/ask/1");
    expect(world.calls).toEqual(["pull", "replace", "forget"]);
    // Where a right asks every time, the page says so before CustosHome answers.
    expect(asked.find((step) => step.what === "forget")).not.toHaveProperty("url");
  });

  it("changes nothing when the person says no or nothing", async () => {
    const no = setUp();
    no.world.policy = { replace: "deny" };
    const denied = await no.update(moving, NEWER, "latest");
    expect(denied?.end).toBe("unchanged");
    expect(no.states(denied)).toEqual(["pull done", "replace failed denied"]);
    const silent = setUp();
    silent.world.policy = { pull: "silent" };
    const nothing = await silent.update(moving, NEWER, "latest");
    expect(nothing?.end).toBe("unchanged");
    expect(silent.states(nothing)).toEqual(["pull failed unanswered"]);
    expect(silent.world.calls).toEqual([]);
  });

  it("names the tool a package keeps locked although CustosHome lists it as allowed", async () => {
    const { world, update } = setUp();
    world.closed = ["docker.images.pull"];
    const run = await update(moving, NEWER, "latest");
    expect(run?.end).toBe("unchanged");
    expect(run?.steps).toMatchObject([
      {
        what: "pull",
        state: "failed",
        why: "forbidden",
        tool: "docker.images.pull",
        says: "No such tool, or you may not use it. (404, not-found)",
      },
    ]);
  });

  it("leaves the old container to the person when it may not bring it back", async () => {
    const { world, updates, through, update, run } = setUp();
    world.status = (age) => ["restarting", `Restarting (1) ${String(age)} seconds ago`];
    world.closed = ["docker.containers.restore"];
    expect((await update(moving, NEWER, "latest"))?.end).toBe("open");
    world.closed = [];
    await updates.decide(PLACE, through(), keyOf(moving), "restore");
    expect((await run())?.end).toBe("back");
  });

  it("says in the words of CustosHome why it did not work", async () => {
    const { world, update } = setUp();
    world.fails = { replace: "port is taken. The old container runs again." };
    const run = await update(moving, NEWER, "latest");
    expect(run?.end).toBe("unchanged");
    expect(run?.steps.at(-1)).toMatchObject({
      why: "said",
      says: "port is taken. The old container runs again.",
    });
  });

  it("brings the old container back when the new one does not stay up", async () => {
    const { world, update, states } = setUp();
    world.status = (age) => ["restarting", `Restarting (1) ${String(age)} seconds ago`];
    const run = await update(moving, NEWER, "latest");
    expect(run?.end).toBe("back");
    expect(states(run)?.slice(2)).toEqual(["check failed down", "restore done"]);
    expect(world.calls).toEqual(["pull", "replace", "restore"]);
  });

  it("trusts a container without a health check only after a minute", async () => {
    const { world, update, seen } = setUp();
    world.status = (age) => [
      "running",
      age < 60 ? `Up ${String(age)} seconds` : "Up About a minute",
    ];
    expect(await update(moving, NEWER, "latest")).toMatchObject({ end: "done" });
    const [from, to] = ["check", "forget"].map((what) =>
      Date.parse(seen.at(-1)?.steps.find((step) => step.what === what)?.at ?? ""),
    );
    expect((to ?? 0) - (from ?? 0)).toBeGreaterThan(50_000);
  });

  it("leaves the decision to a person when it runs but its app does not answer", async () => {
    const { world, updates, through, update, run, states } = setUp();
    world.apps = () => [{ ...app, status: "down" }];
    const open = await update(moving, NEWER, "latest", { apps: [app] });
    expect(open?.end).toBe("open");
    expect(states(open)?.at(-1)).toBe("check failed unclear");
    expect(world.kept).toBe(true);
    // What waits for a decision cannot be put away.
    expect(await updates.seen(PLACE, keyOf(moving))).toBe(false);
    world.apps = () => [app];
    expect(await updates.decide(PLACE, through(), keyOf(moving), "check")).toBe(true);
    expect(await run()).toMatchObject({ end: "done" });
    expect(await updates.decide(PLACE, through(), keyOf(moving), "restore")).toBe(false);
    expect(await updates.seen(PLACE, keyOf(moving))).toBe(true);
    expect(await run()).toBeUndefined();
  });

  it("goes back or keeps the new one as the person decides", async () => {
    for (const [what, end] of [
      ["restore", "back"],
      ["forget", "done"],
    ] as const) {
      const { world, updates, through, update, run } = setUp();
      world.apps = () => [{ ...app, status: "down" }];
      await update(moving, NEWER, "latest", { apps: [app] });
      await updates.decide(PLACE, through(), keyOf(moving), what);
      expect((await run())?.end).toBe(end);
      expect(world.calls.at(-1)).toBe(what);
    }
  });

  it("is patient while CustosHome is out of reach, and takes no step twice", async () => {
    const { world, update, clock } = setUp();
    const status = world.status;
    world.status = (age) => {
      // DNS is gone for two minutes right after the move.
      if (world.awayUntil === 0 && world.kept) world.awayUntil = clock() + 120_000;
      return status(age);
    };
    expect(await update(moving, NEWER, "latest")).toMatchObject({ end: "done" });
    expect(world.awayUntil).toBeGreaterThan(0);
    expect(world.calls).toEqual(["pull", "replace", "forget"]);
  });

  it("goes on after a start of DomusVigil without taking a step again", async () => {
    const { world, kept, make, through, run, states, update } = setUp();
    const over = await update(moving, NEWER, "latest");
    const [full] = kept.get(PLACE) as Record<string, unknown>[];
    // As it was kept while the old container was being replaced.
    world.calls.length = 0;
    world.jobs.length = 0;
    world.kept = true;
    const { to: _to, end: _end, ...rest } = full ?? {};
    const steps = (over?.steps ?? []).slice(0, 2).map((s) => ({ ...s }));
    kept.set(PLACE, [{ ...rest, steps: [steps[0], { ...steps[1], state: "running" }] }]);
    const next = make();
    await next.resume(PLACE, through());
    const resumed = await run(next);
    expect(resumed?.end).toBe("done");
    expect(states(resumed)).toEqual(["pull done", "replace done", "check done", "forget done"]);
    expect(world.calls).toEqual(["forget"]);
  });

  it("sets a fixed version in the compose file too, just for this service", async () => {
    const { world, update, states } = setUp();
    world.policy = { edit: "ask" };
    const run = await update(fixed, higher, "1.2.1");
    expect(run?.end).toBe("done");
    expect(states(run)).toContain("compose done");
    expect(world.bodies[0]).toEqual({ container: "media-web-1", tag: "1.2.1" });
    expect(world.file).toBe(COMPOSE.replace("example/web:1.2.0 #", "example/web:1.2.1 #"));
  });

  it("names the line to change by hand where it may not change the file", async () => {
    const { world, update } = setUp();
    world.locked = ["storage.files.edit"];
    const run = await update(fixed, higher, "1.3.0");
    expect(run).toMatchObject({
      end: "done",
      byHand: {
        file: "/volume1/apps/media/compose.yaml",
        old: "example/web:1.2.0",
        new: "example/web:1.3.0",
      },
    });
    expect(world.file).toBe(COMPOSE);
  });

  it("does not begin with a version nobody offered, or a second time", async () => {
    const { updates, through, candidate } = setUp();
    const one = candidate(fixed, higher);
    const wish = { tag: "9.9.9", by: "Sam" };
    expect(await updates.start(PLACE, through(), one, wish)).toBe(false);
    const both = await Promise.all(
      [1, 2].map(() => updates.start(PLACE, through(), one, { ...wish, tag: "1.3.0" })),
    );
    expect(both.filter(Boolean)).toHaveLength(1);
    await updates.idle();
  });
});

describe("an update with a plan", () => {
  const moving = container("example/web", "latest");
  const fixed = container("example/web", "1.2.0");
  const higher: Found = { version: "1.3.0", higher: ["1.3.0", "1.2.1"] };
  const ask = { pull: "ask", replace: "ask", restore: "ask", forget: "ask" } as const;

  it("asks once for all steps, the way back too, and closes the plan", async () => {
    const { world, update, states, seen } = setUp();
    world.plans = "ask";
    world.policy = ask;
    const run = await update(moving, NEWER, "latest");
    expect(run?.end).toBe("done");
    expect(states(run)).toEqual([
      "plan done",
      "pull done",
      "replace done",
      "check done",
      "forget done",
    ]);
    const asked = seen.flatMap(({ steps }) => steps.filter((step) => step.state === "asked"));
    expect(new Set(asked.map((step) => step.what))).toEqual(new Set(["plan"]));
    expect(asked.at(-1)?.url).toBe("https://home.example.org/ask/2");
    // Handed in once; after that it waits by the id.
    expect(world.proposed).toHaveLength(1);
    const input = { container: "media-web-1" };
    expect(world.proposed[0]).toEqual({
      purpose: "Update Web to 1.1.0",
      steps: [
        { tool: "docker.@nas.images.pull", input },
        { tool: "docker.@nas.containers.replace", input },
        {
          tool: "docker.@nas.containers.restore",
          input,
          when: "only if the new version does not run",
        },
        { tool: "docker.@nas.containers.forget", input, when: "only if the new version runs" },
      ],
    });
    expect(world.ended).toEqual(["plan_1"]);
    expect(Object.keys(run ?? {})).not.toContain("plan");
  });

  it("brings the old container of a fixed version back without another yes", async () => {
    const { world, update } = setUp();
    world.plans = "ask";
    world.policy = ask;
    world.status = (age) => ["restarting", `Restarting (1) ${String(age)} seconds ago`];
    expect((await update(fixed, higher, "1.3.0"))?.end).toBe("back");
    expect(world.calls).toEqual(["pull", "replace", "restore"]);
    // Only what goes to another version names it.
    expect(world.bodies).toEqual([
      { container: "media-web-1", tag: "1.3.0" },
      { container: "media-web-1", tag: "1.3.0" },
      { container: "media-web-1" },
    ]);
  });

  it("changes nothing after a no or without an answer", async () => {
    for (const [policy, why] of [
      ["deny", "denied"],
      ["silent", "unanswered"],
    ] as const) {
      const { world, update, states } = setUp();
      world.plans = policy;
      const run = await update(moving, NEWER, "latest");
      expect(run?.end).toBe("unchanged");
      expect(states(run)).toEqual([`plan failed ${why}`]);
      expect(world.calls).toEqual([]);
    }
  });

  it("asks step by step again when the plan is over", async () => {
    const { world, update, states, seen } = setUp();
    world.plans = "ask";
    world.policy = ask;
    world.planMs = -1;
    const run = await update(moving, NEWER, "latest");
    expect(run?.end).toBe("done");
    expect(states(run)?.[0]).toBe("plan done");
    const asked = seen.flatMap(({ steps }) => steps.filter((step) => step.state === "asked"));
    expect(new Set(asked.map((step) => step.what))).toEqual(
      new Set(["plan", "pull", "replace", "forget"]),
    );
    expect(world.calls).toEqual(["pull", "replace", "forget"]);
  });

  it("keeps the plan while a person decides, so that their decision needs no other yes", async () => {
    const { world, updates, through, update, run } = setUp();
    world.plans = "ask";
    world.policy = { ...ask, restore: "deny" };
    world.apps = () => [{ ...app, status: "down" }];
    expect((await update(moving, NEWER, "latest", { apps: [app] }))?.end).toBe("open");
    expect(world.ended).toEqual([]);
    await updates.decide(PLACE, through(), keyOf(moving), "restore");
    expect((await run())?.end).toBe("back");
    expect(world.ended).toEqual(["plan_1"]);
  });

  it("goes on waiting for the same question after a start of DomusVigil", async () => {
    const { world, kept, make, through, run, seen, update } = setUp();
    world.plans = "ask";
    await update(moving, NEWER, "latest");
    const waiting = seen.find((one) => one.steps[0]?.url !== undefined);
    world.calls.length = 0;
    world.jobs.length = 0;
    // The question is still open in CustosHome.
    await through().hands.propose(DOCKER, "", world.proposed[0]?.steps as never);
    world.proposed.length = 1;
    kept.set(PLACE, [waiting]);
    const next = make();
    await next.resume(PLACE, through());
    expect((await run(next))?.end).toBe("done");
    expect(world.proposed).toHaveLength(1);
    expect(world.calls).toEqual(["pull", "replace", "forget"]);
  });
});

describe("before an update", () => {
  const plan = async (item: Item, found: Found = NEWER, more: Partial<Candidate> = {}) => {
    const { updates, hands, candidate } = setUp();
    return updates.plan(hands(), candidate(item, found, more), "en");
  };

  it("offers every version in between, or just the newest behind a moving tag", async () => {
    const found = { version: "1.3.0", higher: ["1.3.0", "1.2.1"] };
    expect(await plan(container("example/web", "1.2.0"), found)).toMatchObject({
      moving: null,
      choices: [{ tag: "1.3.0" }, { tag: "1.2.1" }],
      compose: { how: "edit", file: "media/compose.yaml" },
    });
    expect(await plan(container("example/web", "latest"))).toMatchObject({
      moving: "latest",
      choices: [{ tag: "latest", name: "1.1.0" }],
    });
  });

  it("says why it does not update", async () => {
    const block = async (...given: Parameters<typeof container>) =>
      (await plan(container(...given))).block;
    expect(await block("ghcr.io/motom001/custoshome", "next")).toBe("custoshome");
    expect(await block("ghcr.io/motom001/domusvigil", "next")).toBe("self");
    expect(await block("jc21/nginx-proxy-manager", "latest")).toBe("proxy");
    expect(await block("example/web", null)).toBe("pinned");
    expect(await block("example/web", "latest", { status: "down" })).toBe("stopped");
    expect(await block("example/web", "latest", { id: "docker:media/web/2" })).toBe("several");
    expect(await block("example/web", "latest")).toBeUndefined();
  });

  it("names the rights the key lacks", async () => {
    const { world, updates, hands, candidate } = setUp();
    world.locked = ["docker.images.pull", "docker.containers.forget"];
    const item = container("example/web", "latest");
    expect(await updates.plan(hands(), candidate(item, NEWER), "en")).toMatchObject({
      block: "rights",
      missing: ["docker.images.pull", "docker.containers.forget"],
    });
  });

  it("knows the last backup where the app reports it, and warns of siblings and DNS", async () => {
    const sensor = {
      id: "jellyfin:last_backup",
      item: "jellyfin:server",
      name: "",
      name_de: "",
      unit: null,
      source: JELLYFIN,
    };
    const item = container("adguard/adguardhome", "latest");
    const other = { ...item, id: "docker:media/second", name: "second" };
    const at = "2026-01-01T03:00:00.000Z";
    const given = { apps: [app], sensors: [{ ...sensor, value: at }], others: [other] };
    expect(await plan(item, NEWER, given)).toMatchObject({
      lastBackup: at,
      dns: true,
      siblings: ["second"],
    });
    const never = await plan(item, NEWER, { apps: [app], sensors: [{ ...sensor, value: null }] });
    expect(never.lastBackup).toBeNull();
    expect(await plan(item, NEWER, { apps: [app] })).not.toHaveProperty("lastBackup");
  });
});

describe("the version in a compose file", () => {
  const of = { service: "web", image: "example/web", from: "1.2.0", to: "1.3.0" };

  it("is found at its own service only", () => {
    const place = versionPlace(COMPOSE, { ...of, service: "worker" });
    expect(place?.old).toBe("  worker:\n    image: example/web:1.2.0");
    expect(place?.new).toBe("  worker:\n    image: example/web:1.3.0");
    expect(versionPlace(COMPOSE, { ...of, service: "db" })).toBeNull();
  });

  it("is left to a person when it stands there as a variable, or there is another one", () => {
    const variable = COMPOSE.replaceAll("1.2.0", "${VERSION}");
    expect(versionPlace(variable, of)).toBeNull();
    expect(versionPlace(COMPOSE.replaceAll("1.2.0", "1.2.5"), of)).toBeNull();
    expect(versionPlace("web:\n  image: example/web:1.2.0\n", of)).toBeNull();
  });
});
