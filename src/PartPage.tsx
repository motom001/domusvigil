/** One part of a service: what is up, what it means, what to do and where. */
import { useState, type ReactNode } from "react";
import { Button, Facts, Markdown, Notice, Tag } from "@basis-app/ui";
import { PageHead, type Texts } from "@basis-app/workbench";
import {
  NOTE_MAX,
  QUIET_HOURS,
  type Service,
  type Settled,
  type ValueRow,
  type VersionRow,
  hasNewer,
} from "../shared/watch.ts";
import { workHref } from "../shared/work.ts";
import { type Times, changed, send } from "./home.ts";
import { CleanupDialog, CleanupProgress } from "./Cleanup.tsx";
import { UpdateDialog, UpdateProgress } from "./Update.tsx";
import {
  type Found,
  KnownTag,
  LightTag,
  SettledTag,
  Step,
  ValueName,
  foundOf,
  partName,
  partState,
  partTitle,
  sinceText,
  stepsOf,
  limitText,
  valueText,
  versionText,
} from "./parts.tsx";

/** A fault that is over: what it was, how it ended, and what helped. */
export function SettledPage({
  settled,
  all,
  texts,
  times,
  manages,
  narrow,
}: {
  readonly settled: Settled;
  readonly all: readonly Found[];
  readonly texts: Texts;
  readonly times: Times;
  readonly manages: boolean;
  readonly narrow: boolean;
}) {
  const { t } = texts;
  const { part, to, end } = settled;
  const found = foundOf(settled, all);
  const [error, setError] = useState(false);
  const now = all.find((x) => x.part.id === part.id);
  const steps = stepsOf(found, texts);
  const [trouble] = part.troubles;
  const means = part.byValue ? t("value.odd-means") : trouble?.help?.means;
  return (
    <div className="app-part">
      <PageHead
        title={partTitle(found, texts)}
        over={`${found.service.name} · ${partName(found, texts)}`}
        narrow={narrow}
        texts={texts}
        help={false}
      />
      <p className="app-tags">
        {end === "known" ? <KnownTag t={t} /> : <SettledTag t={t} />}
        <span className="app-quiet">
          {t(part.atFirst ? "settled.span-at-first" : "settled.span", {
            from: times.at(part.since ?? to),
            to: times.at(to),
          })}
        </span>
      </p>
      <Notice tone="good">{t(`settled.end.${end}`)}</Notice>
      {now && (
        <p>
          <a href={workHref(now.service.id, now.part.id)}>{t("settled.now")}</a>
        </p>
      )}
      {error && <Notice tone="bad">{t("part.failed")}</Notice>}
      {(means || trouble?.detail) && (
        <Block title={t("part.means")}>
          {means && <p>{means}</p>}
          {trouble?.detail && <p>{t("part.said", { detail: trouble.detail })}</p>}
        </Block>
      )}
      {part.values && <Values rows={part.values} texts={texts} times={times} then />}
      {steps.length > 0 && (
        <Block title={t("part.steps")}>
          <ol>
            {steps.map((step) => (
              <li key={step}>
                <Step step={step} part={part} linked={manages && now !== undefined} />
              </li>
            ))}
          </ol>
        </Block>
      )}
      <Facts
        rows={[
          {
            label: t("settled.then"),
            value: part.what === "item" && !part.byValue ? partState(found, texts) : undefined,
          },
          { label: t("part.image"), value: part.image },
          { label: t("part.source"), value: t("part.source-value", { name: part.source }) },
        ]}
      />
      {part.what === "item" && !part.byValue && ((manages && now) || part.note) && (
        <Note
          key={part.note ?? ""}
          note={part.note ?? ""}
          manages={manages && now !== undefined}
          texts={texts}
          save={async (note) => {
            try {
              await send("PUT", `parts/${part.id}`, { note });
              setError(false);
            } catch {
              setError(true);
            }
            changed();
          }}
        />
      )}
    </div>
  );
}

export function PartPage({
  found,
  all,
  texts,
  times,
  at,
  manages,
  narrow,
}: {
  readonly found: Found;
  readonly all: readonly Found[];
  readonly texts: Texts;
  readonly times: Times;
  readonly at: string | null;
  readonly manages: boolean;
  readonly narrow: boolean;
}) {
  const { t } = texts;
  const { service, part } = found;
  const [error, setError] = useState(false);
  const run = async (method: string, body?: unknown) => {
    try {
      await send(method, `parts/${part.id}`, body);
      setError(false);
    } catch {
      setError(true);
    }
    changed();
  };
  const { version } = part;
  // Only what has something newer has a page for it.
  const newerPage = service.parts.find((p) => version?.newer != null && p.versions)?.id;
  const cause = part.cause && all.find((x) => x.part.id === part.cause?.part);
  const steps = stepsOf(found, texts);
  const [trouble, ...others] = part.troubles;
  const upset = part.what === "item" && part.light !== "good" && !part.byValue;
  const canKnow = manages && upset && !part.known;
  const values = part.values && (
    <Block title={t("part.values")}>
      <Values rows={part.values} texts={texts} times={times} manages={manages} />
    </Block>
  );
  const isUpdating = part.updates?.some((run) => !run.to) === true;
  const means = isUpdating
    ? undefined
    : hasNewer(part)
      ? t("version.means")
      : part.byValue
        ? t("value.odd-means")
        : trouble?.help?.means;

  return (
    <div className="app-part">
      <PageHead
        title={partTitle(found, texts)}
        over={`${service.name} · ${partName(found, texts)}`}
        narrow={narrow}
        texts={texts}
        help={false}
      />
      <p className="app-tags">
        <LightTag part={part} t={t} />
        {part.since && (
          <span className="app-quiet">{sinceText(part, texts, times.at(part.since))}</span>
        )}
      </p>
      {error && <Notice tone="bad">{t("part.failed")}</Notice>}
      {part.known && (
        <Notice tone="info">
          {t("part.known-by", { by: part.known.by, when: times.at(part.known.at) })}
        </Notice>
      )}
      {part.quietUntil && (
        <Notice tone="info">{t("part.muted-until", { when: times.at(part.quietUntil) })}</Notice>
      )}
      {manages && service.maybe && (
        <BelongsTo maybe={service.maybe} texts={texts} failed={() => setError(true)} />
      )}
      {part.checking && <Notice tone="info">{t("part.checking-lead")}</Notice>}
      {part.cause && (
        <p>
          <a href={workHref(part.cause.service, part.cause.part)}>
            {t("part.cause", {
              name: cause ? `${cause.service.name}, ${partName(cause, texts)}` : part.cause.name,
            })}
          </a>
        </p>
      )}
      {part.updates?.map((run) => (
        <UpdateProgress key={run.id} run={run} texts={texts} times={times} manages={manages} />
      ))}
      {means && (
        <Block title={t("part.means")}>
          <p>{means}</p>
          {trouble?.detail && <p>{t("part.said", { detail: trouble.detail })}</p>}
        </Block>
      )}
      {part.versions && part.versions.length > 0 && !isUpdating && (
        <Versions
          rows={part.versions}
          busy={part.updates?.some((run) => run.end === "open") === true}
          texts={texts}
          times={times}
          manages={manages}
        />
      )}
      {part.what === "item" && !upset && !part.byValue && (
        <p>{t(part.off ? "part.off-lead" : "part.good-lead")}</p>
      )}
      {part.fine && !part.byValue && (
        <Block title={t("part.fine")}>
          <p>{part.fine}</p>
        </Block>
      )}
      {!upset && values}

      {steps.length > 0 && (
        <Block title={t("part.steps")}>
          <ol>
            {steps.map((step) => (
              <li key={step}>
                <Step step={step} part={part} linked={manages} />
              </li>
            ))}
          </ol>
        </Block>
      )}
      {upset && trouble && !trouble.help && (
        <p>{t("part.no-help", { reason: trouble.detail ?? trouble.reason })}</p>
      )}
      {others.map(({ reason, detail, help }) => (
        <Block key={reason} title={help?.name ?? reason}>
          {(help?.means ?? detail) && <p>{help?.means ?? detail}</p>}
          {help?.means && detail && <p>{t("part.said", { detail })}</p>}
          {help && (
            <ol>
              {help.steps.map((step) => (
                <li key={step}>
                  <Step step={step} part={part} linked={manages} />
                </li>
              ))}
            </ol>
          )}
        </Block>
      ))}
      {upset && (
        <Block title={t("part.where")}>
          <p>
            {t(part.kind === "container" ? "part.where-container" : "part.where-other", {
              name: part.name,
              source: part.source,
            })}
          </p>
          {trouble?.help?.link && (
            <p>
              <a href={trouble.help.link} target="_blank" rel="noreferrer">
                {t("part.more")}
              </a>
            </p>
          )}
        </Block>
      )}
      {part.link && (
        <p>
          <a href={part.link} target="_blank" rel="noreferrer">
            {t("part.open", { name: part.source })} <span aria-hidden="true">↗</span>
          </a>
        </p>
      )}
      {canKnow && part.light !== "muted" && <p className="app-quiet">{t("part.know-hint")}</p>}
      {manages && part.what === "item" && (upset || part.quietUntil) && (
        <div className="app-actions">
          {canKnow && (
            <Button onClick={() => void run("PUT", { known: true })}>{t("part.know")}</Button>
          )}
          {part.known && (
            <Button onClick={() => void run("PUT", { known: false })}>{t("part.not-know")}</Button>
          )}
          {((upset && !part.known) || part.quietUntil) && (
            <Mute
              quiet={part.quietUntil !== undefined}
              t={t}
              mute={(quietHours) => void run("PUT", { quietHours })}
            />
          )}
          {part.gone && (
            <Button kind="danger" onClick={() => void run("DELETE")}>
              {t("part.forget")}
            </Button>
          )}
        </div>
      )}
      {upset && values}

      <Facts
        rows={[
          {
            label: t("part.state"),
            value: part.what === "item" && !part.byValue ? partState(found, texts) : undefined,
          },
          {
            label: t("part.versions"),
            value:
              version &&
              (newerPage ? (
                <a href={workHref(service.id, newerPage)}>{versionText(version, t)}</a>
              ) : (
                versionText(version, t)
              )),
          },
          { label: t("part.image"), value: part.image },
          { label: t("part.source"), value: t("part.source-value", { name: part.source }) },
          { label: t("part.checked"), value: at ? times.ago(at) : t("status.never") },
        ]}
      />
      {/* Beside the notes of the noticeable value an empty second field only confuses. */}
      {part.what === "item" && ((manages && !part.byValue) || part.note) && (
        <Note
          key={part.note ?? ""}
          note={part.note ?? ""}
          manages={manages}
          texts={texts}
          save={(note) => run("PUT", { note })}
        />
      )}
      {part.earlier && (
        <Block title={t("part.earlier")}>
          <ul>
            {part.earlier.map((past) => (
              <li key={past.from}>
                {t("part.earlier-row", {
                  state: t(`light.${past.light}`),
                  from: times.at(past.from),
                  to: times.at(past.to),
                })}
              </li>
            ))}
          </ul>
        </Block>
      )}
    </div>
  );
}

/** Asks which connection a container belongs to, where DomusVigil cannot tell. */
function BelongsTo({
  maybe: { part, services },
  texts: { t },
  failed,
}: {
  readonly maybe: NonNullable<Service["maybe"]>;
  readonly texts: Texts;
  readonly failed: () => void;
}) {
  const choose = async (service: string) => {
    try {
      await send("PUT", `parts/${part}`, { service });
    } catch {
      failed();
      return;
    }
    // This service is gone then, so the container is opened where it is now.
    if (service) window.location.assign(workHref(service, part));
    else changed();
  };
  return (
    <Notice tone="info">
      <p>{t("belongs.lead")}</p>
      <div className="app-actions">
        {services.map(({ id, name }) => (
          <Button key={id} onClick={() => void choose(id)}>
            {t("belongs.to", { name })}
          </Button>
        ))}
        <Button onClick={() => void choose("")}>{t("belongs.alone")}</Button>
      </div>
    </Notice>
  );
}

const Block = ({ title, children }: { readonly title: string; readonly children: ReactNode }) => (
  <section>
    <h2 className="app-title">{title}</h2>
    {children}
  </section>
);

function Note({
  note,
  manages,
  texts: { t },
  save,
}: {
  readonly note: string;
  readonly manages: boolean;
  readonly texts: Texts;
  readonly save: (note: string) => Promise<void>;
}) {
  const [text, setText] = useState(note);
  if (!manages)
    return (
      <Block title={t("part.note")}>
        <Markdown source={note} headingLevel={3} />
      </Block>
    );
  return (
    <form
      className="app-form"
      onSubmit={(event) => {
        event.preventDefault();
        void save(text);
      }}
    >
      <label className="app-field">
        <span>{t("part.note")}</span>
        <textarea
          rows={3}
          maxLength={NOTE_MAX}
          placeholder={t("part.note-hint")}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </label>
      {text !== note && (
        <p>
          <Button type="submit" kind="primary">
            {t("part.note-save")}
          </Button>
        </p>
      )}
    </form>
  );
}

function Versions({
  rows,
  busy,
  texts,
  times,
  manages,
}: {
  readonly rows: readonly VersionRow[];
  /** An update waits for a decision; the next one comes after it. */
  readonly busy: boolean;
  readonly texts: Texts;
  readonly times: Times;
  readonly manages: boolean;
}) {
  const { t } = texts;
  const [error, setError] = useState(false);
  const skip = async ({ id, also, newer, skipped }: VersionRow) => {
    try {
      // An app and its container with the same new version are one decision.
      for (const one of [{ id, newer }, ...(also ? [also] : [])])
        await send("PUT", `versions/${one.id}`, { skip: !skipped, newer: one.newer });
      setError(false);
    } catch {
      setError(true);
    }
    changed();
  };
  // A system that reports an update without its number gives nothing to tell the next one by.
  const canSkip = (row: VersionRow) => row.newer || row.by === "image";
  const hasActions = manages && rows.some((row) => canSkip(row) || row.container);
  const [updating, setUpdating] = useState<VersionRow | null>(null);
  const said = new Set(
    rows.flatMap(({ skipped }) =>
      skipped ? [t("version.skipped-by", { by: skipped.by, when: times.at(skipped.at) })] : [],
    ),
  );
  return (
    <div className="app-scroll">
      {error && <Notice tone="bad">{t("part.failed")}</Notice>}
      {[...said].map((text) => (
        <Notice key={text} tone="info">
          {text}
        </Notice>
      ))}
      <table className="app-table app-versions">
        <thead>
          <tr>
            <th scope="col">{t("version.service")}</th>
            <th scope="col">{t("version.running")}</th>
            <th scope="col">{t("version.newest")}</th>
            {hasActions && <th scope="col" aria-label={t("version.actions")} />}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <th scope="row">{row.name}</th>
              <td>{row.running ?? t("value.unknown")}</td>
              <td>
                <Tag {...(row.skipped ? {} : { tone: "info" as const })}>
                  {row.newer || t("version.new-unnamed")}
                </Tag>{" "}
                {row.link && (
                  <a href={row.link} target="_blank" rel="noreferrer">
                    {t("version.read")}
                  </a>
                )}
                {row.by && (
                  <div className="app-quiet">
                    {t(`version.by-${row.by}`, { tag: row.tag ?? "" })}
                  </div>
                )}
              </td>
              {hasActions && (
                <td>
                  <span className="app-actions__group app-actions__group--beside">
                    {row.container && (
                      <Button kind="primary" disabled={busy} onClick={() => setUpdating(row)}>
                        {t("version.update")}
                      </Button>
                    )}
                    {canSkip(row) && (
                      <Button onClick={() => void skip(row)}>
                        {t(row.skipped ? "version.unskip" : "version.skip")}
                      </Button>
                    )}
                  </span>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {updating && (
        <UpdateDialog
          row={updating}
          texts={texts}
          times={times}
          onClose={() => setUpdating(null)}
        />
      )}
    </div>
  );
}

function normalText({ min, max, is, unit }: ValueRow, { t, language }: Texts): string {
  if (is !== undefined) return t(is ? "value.yes" : "value.no");
  const words = (limit?: number) => (limit === undefined ? "" : limitText(limit, unit, language));
  const [from, to] = [words(min), words(max)];
  if (from && to) return t("value.between", { min: from, max: to });
  return from ? t("value.from", { min: from }) : to ? t("value.to", { max: to }) : "";
}

function Values({
  rows,
  texts,
  times,
  manages = false,
  then = false,
}: {
  readonly rows: readonly ValueRow[];
  readonly texts: Texts;
  readonly times: Times;
  /** May this person say something about a value? */
  readonly manages?: boolean;
  /** As they were, not as they are. */
  readonly then?: boolean;
}) {
  const { t } = texts;
  return (
    <div className="app-scroll">
      <table className="app-table">
        <thead>
          <tr>
            <th scope="col">{t("value.name")}</th>
            <th scope="col">{t(then ? "value.then" : "value.now")}</th>
            <th scope="col">{t("value.normal")}</th>
            {manages && <th scope="col" aria-label={t("value.say")} />}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <Value key={row.id} row={row} texts={texts} times={times} manages={manages} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** One value, and below it what people said about it. */
function Value({
  row,
  texts,
  times,
  manages,
}: {
  readonly row: ValueRow;
  readonly texts: Texts;
  readonly times: Times;
  readonly manages: boolean;
}) {
  const { t } = texts;
  const { id, name, link, odd, accepted, known, quietUntil, note, affected, more, cleanup } = row;
  const canClean = manages && row.cleanable && (!cleanup || cleanup.to !== undefined);
  const [cleaning, setCleaning] = useState(false);
  const up = odd && !accepted;
  // What is up shows its buttons at once, everything else on demand.
  const [chosen, setChosen] = useState<boolean>();
  const open = manages && (chosen ?? up);
  const [error, setError] = useState(false);
  const run = async (body: unknown) => {
    try {
      await send("PUT", `values/${id}`, body);
      setError(false);
    } catch {
      setError(true);
    }
    changed();
  };
  const now = valueText(row.value, row.unit, texts);
  const said = affected || cleanup || canClean || known || quietUntil || (note && !open) || open;
  return (
    <>
      <tr {...(said ? { className: "app-table__more" } : {})}>
        <th scope="row">
          <ValueName name={name} link={link} t={t} />
        </th>
        <td>
          <span className="app-tags">
            {up ? (
              <Tag tone="warn" dot>
                {now}
              </Tag>
            ) : (
              now
            )}
            {known && !up && <Tag small>{t("part.known")}</Tag>}
            {quietUntil && <Tag small>{t("part.quiet")}</Tag>}
          </span>
        </td>
        <td>{normalText(row, texts)}</td>
        {manages && (
          <td>
            <Button
              small
              aria-expanded={open}
              aria-label={`${t("value.say")}: ${name}`}
              onClick={() => setChosen(!open)}
            >
              {t(open ? "value.less" : "value.more")}
            </Button>
          </td>
        )}
      </tr>
      {said && (
        <tr>
          <td colSpan={manages ? 4 : 3}>
            {affected && (
              <details open={up}>
                <summary>{t("value.which", { count: affected.length + (more ?? 0) })}</summary>
                <ul className="app-affected">
                  {affected.map((one) => (
                    <li key={one.id}>
                      <ValueName name={one.name} link={one.link} t={t} />
                      {one.detail && <span className="app-quiet"> {one.detail}</span>}
                    </li>
                  ))}
                  {more && <li className="app-quiet">{t("value.which-more", { count: more })}</li>}
                </ul>
              </details>
            )}
            {cleanup && (
              <CleanupProgress run={cleanup} texts={texts} times={times} manages={manages} />
            )}
            {canClean && (
              <div className="app-actions">
                <Button onClick={() => setCleaning(true)}>{t("cleanup.open")}</Button>
              </div>
            )}
            {cleaning && <CleanupDialog id={id} texts={texts} onClose={() => setCleaning(false)} />}
            {known && (
              <p className="app-quiet">
                {t(up ? "value.known-worse" : odd ? "value.known-by" : "value.known-waits", {
                  by: known.by,
                  when: times.at(known.at),
                  value: valueText(known.value, row.unit, texts),
                })}
              </p>
            )}
            {quietUntil && (
              <p className="app-quiet">{t("part.muted-until", { when: times.at(quietUntil) })}</p>
            )}
            {note && !open && <Markdown source={note} headingLevel={3} />}
            {error && <Notice tone="bad">{t("part.failed")}</Notice>}
            {open && (
              <>
                {(odd || known || quietUntil) && (
                  <div className="app-actions">
                    {up && (
                      <Button onClick={() => void run({ known: true })}>{t("part.know")}</Button>
                    )}
                    {known && (
                      <Button onClick={() => void run({ known: false })}>
                        {t("part.not-know")}
                      </Button>
                    )}
                    <Mute
                      quiet={quietUntil !== undefined}
                      t={t}
                      mute={(quietHours) => void run({ quietHours })}
                    />
                  </div>
                )}
                <Note
                  key={note ?? ""}
                  note={note ?? ""}
                  manages
                  texts={texts}
                  save={(text) => run({ note: text })}
                />
              </>
            )}
          </td>
        </tr>
      )}
    </>
  );
}

function Mute({
  quiet,
  t,
  mute,
}: {
  readonly quiet: boolean;
  readonly t: Texts["t"];
  readonly mute: (hours: number) => void;
}) {
  if (quiet) return <Button onClick={() => mute(0)}>{t("part.unmute")}</Button>;
  return (
    <span className="app-actions__group">
      <span className="app-quiet">{t("part.mute")}</span>
      {QUIET_HOURS.map((hours) => (
        <Button
          key={hours}
          small
          aria-label={`${t("part.mute")} ${t(`part.hours-${String(hours)}`)}`}
          onClick={() => mute(hours)}
        >
          {t(`part.hours-${String(hours)}`)}
        </Button>
      ))}
    </span>
  );
}
