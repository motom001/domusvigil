/**
 * The app's server, put together from the packages: accounts and sign-in pages, the Workbench, and the
 * app's own part (`watch/`). It knows no port and no folder, so tests run it as a function.
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  AdminAreas,
  Accounts,
  AuditLog,
  Oidc,
  Passkeys,
  PasswordLinks,
  PasswordSignIn,
  Rescue,
  SecondFactor,
  Sessions,
  SignInFlow,
  SignInGuard,
  accountRoutes,
  chain,
  fromThisSite,
  oidcRoutes,
  pageRoutes,
  passkeyRoutes,
  serverKeySecrets,
  sessionOf,
  signInHeaders,
  signInRedirect,
  type Handler,
  type RequestInfo,
  type ServerKey,
  type Store,
} from "@basis-app/server";
import {
  createErrorsServer,
  createLog,
  createLogServer,
  createVersionsServer,
  createWorkbenchServer,
  OVERVIEW,
  installedVersion,
} from "@basis-app/workbench/server";
import { isAccountPage } from "../shared/account.ts";
import { APP, shortVersion } from "../shared/app.ts";
import { areas } from "../shared/areas.ts";
import { TEXTS } from "../shared/texts.ts";
import { isWorkPage, WORK } from "../shared/work.ts";
import { waits } from "../shared/watch.ts";
import { createReader } from "./reader.ts";
import { released } from "./version.ts";
import { createMonitor } from "./watch/monitor.ts";
import { watchRoutes, watchRules } from "./watch/routes.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const { repository } = JSON.parse(read("../package.json")) as {
  repository: string;
};

export interface AppOptions {
  readonly store: Store;
  readonly key: ServerKey;
  readonly publicUrl: string;
  /** The file that asks for emergency access, in the data folder; without it there is none. */
  readonly rescueFile?: string;
  /** Without a connection to CustosHome: show a made-up home. */
  readonly demo?: boolean;
  /** For CustosHome and the registries; tests pass their own. */
  readonly fetch?: typeof fetch;
  /** Of this build (`version.ts`); default the last release. */
  readonly version?: string;
  /** Where the technical log goes besides the Workbench; default the console. */
  readonly out?: (line: string) => void;
}

type Session = Awaited<ReturnType<typeof sessionOf>>;

export function createApp({
  store,
  key,
  publicUrl,
  rescueFile,
  demo = false,
  version = released,
  out,
  fetch: fetcher,
}: AppOptions) {
  const clock = Date.now;
  const settings = store.settings;
  const log = createLog({ modules: ["watch"], ...(out ? { out } : {}) });

  // Accounts and sign-in.
  const audit = new AuditLog(store, clock);
  const accounts = new Accounts(store, audit, clock);
  const passwords = new PasswordSignIn(store, audit, clock);
  const sessions = new Sessions(store, audit, clock);
  const secondFactor = new SecondFactor(store, audit, clock, key, APP.name);
  const guard = new SignInGuard(store, audit, clock);
  const flow = new SignInFlow(store, audit, clock, passwords, secondFactor, sessions, guard);
  // Passkeys work over HTTPS and on localhost; elsewhere "My account" says so.
  const passkeys = new Passkeys({
    store,
    log: audit,
    clock,
    name: APP.name,
    publicUrl: () => publicUrl,
    secondFactor,
    guard,
    sessions,
  }).attach(flow);
  // Sign-in through a provider (OpenID Connect): off until an admin sets it up under Sign-in protection.
  const provider = new Oidc({
    settings,
    short: store.short,
    secrets: serverKeySecrets(key),
    accounts,
    findAccount: (email) => store.accounts.findByEmail(email),
    sessions,
    log: audit,
    clock,
    app: APP.name,
    ...(fetcher ? { fetch: fetcher } : {}),
  });
  // No mail yet: an admin passes invitation and password links on by hand.
  const links = new PasswordLinks({
    store,
    log: audit,
    clock,
    passwords,
    publicUrl,
    passwordAllowed: (account) => provider.passwordAllowed(account),
  });
  const adminAreas = new AdminAreas(store, audit, clock);
  // When no admin can sign in any more: whoever may write into the data folder gets a link.
  const rescue = rescueFile
    ? new Rescue({
        store,
        log: audit,
        clock,
        accounts,
        passwords,
        secondFactor,
        passkeys,
        file: rescueFile,
        publicUrl,
      })
    : undefined;
  accounts.onAccessEnded((id) => sessions.endAccount(id));
  accounts.onAccessEnded((id) => links.end(id));

  // Who is behind a request, looked up once.
  const people = new WeakMap<Request, Promise<Session>>();
  const session = async (request: Request) => (await people.get(request)) ?? null;
  const authenticate = async (request: Request) => (await session(request))?.actor ?? null;
  const person = async (request: Request) => (await session(request))?.account.id ?? null;
  const actor = async (request: Request) => (await session(request))?.account.name ?? "unknown";

  const pages = pageRoutes({
    site: APP.name,
    flow,
    sessions,
    links,
    home: WORK,
    passkeys: true,
    provider,
    ...(rescue ? { rescue } : {}),
    account: { accounts, passwords, secondFactor },
    brand: {
      accent: APP.colour,
      accentInk: APP.colourInk,
      accentDark: APP.colourDark,
      accentDarkInk: APP.colourDarkInk,
      logo: read("../public/logo.svg"),
    },
  });
  const passkeyPages = passkeyRoutes({ passkeys, flow, sessions, site: APP.name, home: WORK });
  const providerRoutes = oidcRoutes(provider, {
    site: APP.name,
    baseUrl: publicUrl,
    authenticate,
    adminAreas,
    session: async (request) => (await session(request))?.session ?? null,
    signOut: (ended) => sessions.signOut(ended),
  });
  const providerPages: Handler = async (request, info) =>
    (await providerRoutes(request, info)) ?? null;
  const accountApi = accountRoutes({
    store,
    guard,
    accounts,
    passwords,
    sessions,
    secondFactor,
    links,
    adminAreas,
    authenticate,
    clock,
  });

  // The app's own part, then the Workbench with its standard areas.
  const monitor = createMonitor({
    store: settings,
    key,
    logger: log.module("watch"),
    demo,
    clock,
    version: shortVersion(version),
    // A link to the server itself leads nowhere on a phone.
    ...(/^https?:\/\/(?:localhost|127\.)/u.test(publicUrl) ? {} : { address: publicUrl }),
    ...(fetcher ? { fetch: fetcher } : {}),
  });
  const reader = createReader({
    store: settings,
    logger: log.module("watch"),
    clock,
    version: shortVersion(version),
    report: monitor.report,
  });
  const watch = watchRoutes({
    monitor,
    reader,
    actor,
    language: (request) => workbench.language(request),
  });
  const errors = createErrorsServer({ version, actor, logger: log.module("workbench") });
  const versions = createVersionsServer({
    build: {
      name: APP.name,
      version,
      built: null,
      commit: version.split("+")[1] ?? null,
      repository,
    },
    libraries: Object.fromEntries(
      ["@basis-app/server", "@basis-app/ui", "@basis-app/workbench", "react"].map((name) => [
        name,
        installedVersion(name),
      ]),
    ),
    logger: log.module("workbench"),
  });
  const logServer = createLogServer({
    log,
    store: settings,
    actor,
    // Sign-ins and changes to accounts are kept for good; the page shows names instead of ids.
    audit: async (request, query) => {
      const who = (await session(request))?.account;
      if (!who) return [];
      const names = new Map((await store.accounts.list()).map(({ id, name }) => [id, name]));
      const nameOf = (id: string | null) => (id === null ? null : (names.get(id) ?? id));
      return (await audit.read(who, query)).map(
        ({ seq, at, actor: by, action, target, result, via }) => ({
          ...{ seq, at, action, result, via },
          actor: nameOf(by),
          target: nameOf(target),
        }),
      );
    },
  });
  const workbench = createWorkbenchServer({
    areas,
    store: settings,
    logger: log.module("workbench"),
    rights: {
      // Admins manage what their account allows; everyone else who is signed in manages nothing.
      async managedAreas(request) {
        const who = await authenticate(request);
        if (!who) return false;
        const managed = await adminAreas.managedAreas(who);
        return managed === false ? [] : managed;
      },
      actor,
      person,
    },
    // What the Workbench shows; `versions` above names the whole build.
    app: {
      name: APP.name,
      version: shortVersion(version),
      repository: `https://github.com/${repository}`,
    },
    brand: { primary: APP.colour, logo: read("../public/logo.svg") },
    counters: {
      errors: () => errors.counter(),
      users: async () => (await store.accounts.list()).filter((a) => !a.locked).length,
    },
    overview: [
      {
        area: OVERVIEW,
        cards: async () => {
          const { from, services } = await monitor.state("en");
          if (from === "nowhere") return [];
          const open = services.flatMap((s) => s.parts).filter(waits);
          const bad = open.filter((part) => part.light === "bad").length;
          return [
            {
              id: "watch",
              area: OVERVIEW,
              title: { key: "status.card" },
              value: open.length,
              tone: bad ? "bad" : open.length ? "warn" : "good",
              href: WORK,
            },
          ];
        },
        notices: async () => {
          const { from } = await monitor.state("en");
          if (from === "custoshome") {
            const { trouble } = await monitor.mqtt();
            if (!trouble) return [];
            return [
              {
                key: "mqtt",
                level: "warn",
                area: "mqtt",
                text: { key: `mqtt.trouble.${trouble.why}` },
                action: { label: { key: "mqtt.open" }, href: areas.href("mqtt") },
              },
            ];
          }
          return [
            {
              key: "connection",
              level: "info",
              area: "connection",
              text: { key: `connection.notice.${from}` },
              action: {
                label: { key: "connection.set-up" },
                href: areas.href("connection"),
              },
            },
          ];
        },
      },
      errors.overview,
    ],
    // Every route of the Workbench belongs to an area; without a rule only full admins get in.
    rules: [...watchRules, ...errors.rules, ...versions.rules, ...logServer.rules],
    languages: { texts: TEXTS.de },
  });

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json; charset=utf-8", ...signInHeaders(status) },
    });

  /** The JSON routes, for signed-in people only. */
  const api: Handler = async (request, info) => {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return null;
    if (url.pathname === "/api/status") return json({ state: "running", version });
    if (!(await session(request))) return json({ error: "not-signed-in" }, 401);
    try {
      return (
        (await accountApi(request, info)) ??
        (await workbench.handle(request)) ??
        (url.pathname === "/api/client-errors" ? await errors.handle(request) : null) ??
        // The work area is open to everyone who is signed in; from here on the Workbench's rights count.
        (await watch.open(request)) ??
        (await workbench.guard(request)) ??
        (await watch.managed(request)) ??
        (await logServer.handle(request)) ??
        (await errors.handle(request)) ??
        (await versions.handle(request)) ??
        json({ error: "not-found" }, 404)
      );
    } catch (error) {
      log.module("system").error("A request failed", { path: url.pathname, error: String(error) });
      await errors.capture(error);
      return json({ error: "failed" }, 500);
    }
  };

  /** The page itself opens only after sign-in. */
  const start: Handler = async (request) => {
    const { pathname } = new URL(request.url);
    const page =
      isWorkPage(pathname) || /^\/workbench(\/|$)/u.test(pathname) || isAccountPage(pathname);
    if (pathname !== "/" && !page) return null;
    if (!(await session(request))) return signInRedirect(request);
    if (pathname !== "/") return null;
    return new Response(null, { status: 303, headers: { Location: WORK } });
  };

  const handler: Handler = async (request, info: RequestInfo) => {
    // Changes come only from pages of this app. The listener of `main.ts` asks the same; asked here, it holds
    // for every way the app is served.
    if (!fromThisSite(request, info)) return json({ error: "other-site" }, 403);
    people.set(request, sessionOf(sessions, request, info));
    const { pathname } = new URL(request.url);
    // Other programs come with a key instead of a session.
    const read = await reader.handle(request);
    if (read) return read;
    // "My account" is a page in the browser; `pages` would answer with its plain one.
    if (request.method === "GET" && isAccountPage(pathname)) return start(request, info);
    // Every line that a request leaves in the log names the person, and the request it belongs to.
    const account = (await session(request))?.account.name;
    return log.withContext(
      { request: randomUUID().slice(0, 8), ...(account ? { account } : {}) },
      () => chain(passkeyPages, providerPages, pages, api, start)(request, info),
    );
  };

  return {
    handler,
    rules: workbench.rules,
    log,
    monitor,
    rescue,

    /** The first account, once: an admin whose password is shown only now. */
    async firstAccount(email: string, password: string): Promise<boolean> {
      if ((await store.accounts.list()).length > 0) return false;
      const system = { account: null, via: "system", viaId: null } as const;
      const admin = await accounts.create(system, { email, name: "Admin", role: "admin" });
      await passwords.setPassword(system, admin.id, password);
      return true;
    },
  };
}
