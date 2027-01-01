/**
 * The work area: the dashboard, the filters and every service with its parts. On the left the navigation,
 * in the middle the parts, on the right one part with its way out.
 */
import { useMemo, useState } from "react";
import { EntryList, ListEntry, ListHead, Notice, SideNav } from "@basis-app/ui";
import { PHONE_UP_TO, PageHead, WorkArea, useNarrow, type Texts } from "@basis-app/workbench";
import { STORAGE_PREFIX } from "../shared/app.ts";
import {
  GROUPS,
  type HomeState,
  type Light,
  type Part,
  type Settled,
  hasNewer,
  plainStep,
  waits,
} from "../shared/watch.ts";
import {
  ALL,
  FILTERS,
  type Filter,
  WORK,
  isFilter,
  settledOf,
  settledView,
  workHref,
} from "../shared/work.ts";
import { type Times, useTimes, useWatch } from "./home.ts";
import {
  type Found,
  LightTag,
  SettledTag,
  foundOf,
  partName,
  partState,
  partTitle,
  sinceText,
  stepsOf,
} from "./parts.tsx";
import { PartPage, SettledPage } from "./PartPage.tsx";

const FITS: Readonly<Record<Filter, (part: Part) => boolean>> = {
  "is-broken": (part) => part.light === "bad",
  "is-noticeable": (part) => part.light === "warn",
  "is-new": hasNewer,
};
const RANK: Readonly<Record<Light, number>> = { bad: 0, warn: 1, muted: 2, good: 3 };
/** Broken first; what somebody knows about comes after the rest. */
const urgency = ({ part }: Found) => (part.known ? 10 : 0) + RANK[part.light];
/** Unknown without a known cause needs a look too; muted entries do not. */
const isOpen = (part: Part) =>
  part.light === "bad" ||
  part.light === "warn" ||
  (part.light === "muted" && !part.cause && !part.quietUntil) ||
  hasNewer(part);

export function StatusPage({
  texts,
  view,
  part: asked,
  person,
  manages,
}: {
  readonly texts: Texts;
  readonly view?: string;
  readonly part?: string;
  readonly person: string;
  /** May this person change what is watched? */
  readonly manages: boolean;
}) {
  const { t } = texts;
  const { data: state, failed } = useWatch<HomeState>("state", true);
  const narrow = useNarrow(PHONE_UP_TO);
  const times = useTimes(texts.language);
  const all = useMemo(
    () =>
      (state?.services ?? []).flatMap((service) =>
        service.parts.map((part) => ({ service, part })),
      ),
    [state],
  );
  // The page of a newer version ends with the update; its old address leads to the service.
  const isOver = asked?.startsWith("v.") && state && !all.some((x) => x.part.id === asked);
  const chosen = isOver ? undefined : asked;
  const common = {
    name: t("status.all"),
    texts,
    person,
    storagePrefix: STORAGE_PREFIX,
    usualColumns: () => ({ left: 270 }),
  };
  const nav = state && (
    <Navigation texts={texts} state={state} all={all} view={view} part={chosen} />
  );

  if (!state)
    return (
      <WorkArea
        {...common}
        home={WORK}
        views={null}
        open="loading"
        page={
          failed ? (
            <Notice tone="bad">{t("status.failed")}</Notice>
          ) : (
            <p className="app-quiet">{t("status.loading")}</p>
          )
        }
      />
    );

  if (view === undefined || view === ALL)
    return (
      <WorkArea
        {...common}
        home={workHref(ALL)}
        open={view === ALL ? undefined : "dashboard"}
        views={nav}
        page={<Dashboard texts={texts} state={state} all={all} times={times} manages={manages} />}
      />
    );

  const back = narrow && (
    <p className="ba-wb-phonehead">
      <a href={workHref(ALL)}>‹ {t("status.all")}</a>
    </p>
  );
  const settledPage = (settled: Settled) => (
    <SettledPage
      key={settled.id}
      settled={settled}
      all={all}
      texts={texts}
      times={times}
      manages={manages}
      narrow={narrow}
    />
  );

  const settledFilter = settledOf(view);
  if (settledFilter) {
    const over = state.settled.filter(({ part }) => FITS[settledFilter](part));
    const one = over.find((x) => x.id === chosen) ?? (chosen || narrow ? undefined : over[0]);
    const list = (
      <>
        {back}
        <ListHead title={t(`status.${settledFilter}`)} />
        <OpenOrSettled filter={settledFilter} settled state={state} all={all} t={t} />
        {over.length === 0 && <p className="app-quiet">{t("status.nothing-settled")}</p>}
        <EntryList label={t("status.entries")}>
          {over.map((x) => {
            const found = foundOf(x, all);
            return (
              <ListEntry
                key={x.id}
                title={found.service.name}
                {...(x.part.what === "item" ? { id: partName(found, texts) } : {})}
                sub={`${partState(found, texts)}, ${times.at(x.to)}`}
                tag={<SettledTag t={t} />}
                current={x === one}
                href={workHref(view, x.id)}
              />
            );
          })}
        </EntryList>
      </>
    );
    const own = {
      ...common,
      name: t(`status.${settledFilter}`),
      home: workHref(view),
      open: chosen,
      list,
      page: one ? (
        settledPage(one)
      ) : chosen ? (
        <Notice tone="warn">{t("status.gone")}</Notice>
      ) : (
        <p className="app-quiet">{t(over.length ? "status.pick" : "status.nothing-settled")}</p>
      ),
    };
    return narrow ? <WorkArea {...own} /> : <WorkArea {...own} views={nav} />;
  }

  const service = state.services.find((s) => s.id === view);
  const filter = isFilter(view) ? view : undefined;
  const found = all.filter((x) => (filter ? FITS[filter](x.part) : x.service === service));
  if (filter) found.sort((a, b) => urgency(a) - urgency(b));
  const title = filter ? t(`status.${filter}`) : (service?.name ?? t("status.gone"));
  // On a computer the most urgent part is open at once; on a phone the list comes first.
  const listed = found.find((x) => x.part.id === chosen);
  // What was open when the person came stays readable, also after it has left the list.
  const elsewhere = listed ? undefined : all.find((x) => x.part.id === chosen);
  const over =
    listed || (elsewhere && elsewhere.part.light !== "good")
      ? undefined
      : state.settled.find(
          (x) => x.part.id === chosen && (!filter || filter === "is-new" || FITS[filter](x.part)),
        );
  const shown =
    listed ??
    elsewhere ??
    (chosen || narrow
      ? undefined
      : [...found].sort(
          (a, b) => urgency(a) - urgency(b) || Number(hasNewer(b.part)) - Number(hasNewer(a.part)),
        )[0]);
  const list = (
    <>
      {back}
      <ListHead title={title} />
      {filter && filter !== "is-new" && (
        <OpenOrSettled filter={filter} settled={false} state={state} all={all} t={t} />
      )}
      {found.length === 0 && (
        <p className="app-quiet">{t(filter ? "status.nothing-up" : "status.gone")}</p>
      )}
      <EntryList label={t("status.entries")}>
        {found.map((x) => (
          <ListEntry
            key={x.part.id}
            title={filter ? x.service.name : partName(x, texts)}
            {...(filter && x.part.what === "item" ? { id: partName(x, texts) } : {})}
            sub={partState(x, texts)}
            tag={<LightTag part={x.part} t={t} />}
            current={x === shown}
            href={workHref(view, x.part.id)}
          />
        ))}
      </EntryList>
    </>
  );
  const page = over ? (
    settledPage(over)
  ) : shown ? (
    <PartPage
      key={shown.part.id}
      found={shown}
      all={all}
      texts={texts}
      times={times}
      at={state.at}
      manages={manages}
      narrow={narrow}
    />
  ) : chosen ? (
    <Notice tone="warn">{t("status.gone")}</Notice>
  ) : (
    <p className="app-quiet">{t(found.length ? "status.pick" : "status.nothing-up")}</p>
  );
  const own = { ...common, name: title, home: workHref(view), open: chosen, page };
  return narrow ? <WorkArea {...own} list={list} /> : <WorkArea {...own} views={nav} list={list} />;
}

/** Two lists of one filter: what lasts, and what is over. */
function OpenOrSettled({
  filter,
  settled,
  state,
  all,
  t,
}: {
  readonly filter: Filter;
  readonly settled: boolean;
  readonly state: HomeState;
  readonly all: readonly Found[];
  readonly t: Texts["t"];
}) {
  const fits = ({ part }: { readonly part: Part }) => FITS[filter](part);
  const choices = [
    { view: filter, label: "status.open", count: all.filter(fits).length, current: !settled },
    {
      view: settledView(filter),
      label: "status.settled",
      count: state.settled.filter(fits).length,
      current: settled,
    },
  ];
  return (
    <nav className="app-switch" aria-label={t("status.settled-tabs")}>
      {choices.map(({ view, label, count, current }) => (
        <a key={view} href={workHref(view)} {...(current ? { "aria-current": "page" } : {})}>
          {t(label)} <span>{count}</span>
        </a>
      ))}
    </nav>
  );
}

function Navigation({
  texts,
  state,
  all,
  view,
  part: chosen,
}: {
  readonly texts: Texts;
  readonly state: HomeState;
  readonly all: readonly Found[];
  readonly view: string | undefined;
  readonly part: string | undefined;
}) {
  const { t, language } = texts;
  const ids = state.services.map((s) => s.id);
  // Folded at first, except where the person came in.
  const [open, setOpen] = useState<readonly string[]>(chosen && view ? [view] : []);
  return (
    <SideNav
      // The navigation keeps by itself what is folded; a new service starts folded too.
      key={ids.join(" ")}
      closed={ids.filter((id) => !open.includes(id))}
      onFold={(closed) => setOpen(ids.filter((id) => !closed.includes(id)))}
      current={view === undefined || view === ALL ? "dashboard" : (settledOf(view) ?? view)}
      locale={language}
      texts={{
        label: t("status.nav"),
        search: t("status.search"),
        nothing: t("status.nothing-found"),
        parts: t("status.parts"),
      }}
      groups={[
        { items: [{ id: "dashboard", label: t("status.dashboard"), href: WORK }] },
        {
          title: t("status.up"),
          items: FILTERS.map((filter) => {
            const found = all.filter(({ part }) => FITS[filter](part));
            return {
              id: filter,
              label: t(`status.${filter}`),
              href: workHref(filter),
              count: found.length,
              countKind:
                filter !== "is-new" && found.some(({ part }) => waits(part))
                  ? ("waiting" as const)
                  : ("amount" as const),
            };
          }),
        },
        ...GROUPS.map((group) => ({
          title: t(`group.${group}`),
          items: state.services
            .filter((service) => service.group === group)
            .map((service) => ({
              id: service.id,
              label: service.name,
              href: workHref(service.id),
              ...(service.light !== "good"
                ? { tag: { label: t(`light.${service.light}`), tone: service.light } }
                : service.newer
                  ? { tag: { label: t("part.new"), tone: "info" as const } }
                  : {}),
              children: service.parts.map((part) => ({
                id: part.id,
                label: partName({ service, part }, texts),
                href: workHref(service.id, part.id),
                current: view === service.id && chosen === part.id,
                ...(hasNewer(part)
                  ? { note: t("part.new") }
                  : part.light !== "good"
                    ? { note: t(`light.${part.light}`) }
                    : {}),
              })),
            })),
        })).filter((group) => group.items.length > 0),
      ]}
    />
  );
}

/** One sentence for everyone who lives there, before any detail. */
function summary({ t }: Texts, state: HomeState, all: readonly Found[]): string {
  if (state.failure) return t("sum.muted");
  const of = (light: Light) => all.filter(({ part }) => part.light === light && !part.quietUntil);
  const bad = of("bad");
  const found = bad.length ? bad : of("warn");
  if (!found.length)
    return t(state.services.some((s) => s.light === "good") ? "sum.good" : "sum.muted");
  const names = [...new Set(found.map(({ service }) => service.name))];
  const by = found.every(({ part }) => part.known) ? found[0]?.part.known?.by : undefined;
  const text = t(bad.length ? "sum.bad" : "sum.warn", {
    count: names.length,
    names: names.join(", "),
  });
  return by ? `${text} ${t("sum.known", { by })}` : text;
}

function Dashboard({
  texts,
  state,
  all,
  times,
  manages,
}: {
  readonly texts: Texts;
  readonly state: HomeState;
  readonly all: readonly Found[];
  readonly times: Times;
  readonly manages: boolean;
}) {
  const { t } = texts;
  const { services, failure, from, at } = state;
  const connect = manages && (
    <p>
      <a className="ba-button ba-button--primary" href="/workbench/connection">
        {t(failure ? "failure.open" : "status.connect")}
      </a>
    </p>
  );
  const head = (
    <PageHead title={t("status.dashboard")} over={t("app.work")} texts={texts} help={false}>
      {at ? t("status.checked", { when: times.ago(at) }) : t("status.never")}
    </PageHead>
  );
  if (from === "nowhere")
    return (
      <div className="app-dash">
        {head}
        <Notice tone="info">{t("status.nowhere")}</Notice>
        {connect}
      </div>
    );

  const count = (filter: Filter) => all.filter(({ part }) => FITS[filter](part)).length;
  const good = services.filter((s) => s.light === "good").length;
  const unknown = services.filter((s) => s.light === "muted").length;
  const cards = [
    { id: "is-broken", tone: "bad", value: count("is-broken"), sub: t("card.bad") },
    { id: "is-noticeable", tone: "warn", value: count("is-noticeable"), sub: t("card.warn") },
    {
      id: "good",
      tone: "good",
      value: good,
      sub: t(unknown ? "card.good-unknown" : "card.good", { count: services.length, unknown }),
    },
    { id: "is-new", tone: "info", value: count("is-new"), sub: t("card.new") },
  ];
  const open = all
    .filter(({ part }) => isOpen(part))
    .sort(
      (a, b) =>
        urgency(a) - urgency(b) ||
        Number(b.service.group === "own") - Number(a.service.group === "own"),
    );

  return (
    <div className="app-dash">
      {head}
      {from === "demo" && <Notice tone="info">{t("status.demo")}</Notice>}
      <p className="app-dash__sum">{summary(texts, state, all)}</p>
      {failure ? (
        <>
          <Notice tone="bad">{t(`failure.${failure.why}`)}</Notice>
          <p className="app-quiet">
            {t("failure.since", {
              when: times.at(failure.since),
              last: at ? times.at(at) : "–",
            })}
          </p>
          {connect}
        </>
      ) : services.length === 0 ? (
        <p className="app-quiet">{t("status.nothing-watched")}</p>
      ) : (
        <>
          <ul className="ba-wb-cards">
            {cards.map(({ id, tone, value, sub }) => {
              const content = (
                <>
                  <span className="ba-wb-card__title">
                    {t(isFilter(id) ? `status.${id}` : `light.${id}`)}
                  </span>
                  <span className="ba-wb-card__value" {...(value ? { "data-tone": tone } : {})}>
                    {value}
                  </span>
                  <span className="ba-wb-card__sub">{sub}</span>
                </>
              );
              return (
                <li key={id} className="ba-wb-card">
                  {isFilter(id) ? <a href={workHref(id)}>{content}</a> : <div>{content}</div>}
                </li>
              );
            })}
          </ul>
          <h2 className="app-title">{t("todo.title")}</h2>
          {open.length === 0 && <Notice tone="good">{t("todo.none")}</Notice>}
          <ul className="app-todo">
            {open.map((x) => (
              <li key={x.part.id}>
                <Message found={x} texts={texts} times={times} />
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function Message({
  found,
  texts,
  times,
}: {
  readonly found: Found;
  readonly texts: Texts;
  readonly times: Times;
}) {
  const { t } = texts;
  const { service, part } = found;
  const [step] = stepsOf(found, texts);
  const about =
    part.versions || part.byValue
      ? partState(found, texts)
      : part.since && sinceText(part, texts, times.at(part.since));
  return (
    <a className="app-message" href={workHref(service.id, part.id)}>
      <span className="app-message__head">
        <strong>{partTitle(found, texts)}</strong>
        <span className="app-tags">
          <LightTag part={part} t={t} />
        </span>
      </span>
      {about && <span className="app-quiet">{about}</span>}
      {step && <span>{t("todo.next", { step: plainStep(step) })}</span>}
    </a>
  );
}
