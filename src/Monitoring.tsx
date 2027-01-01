/** Workbench: what is watched, by connection, because connections are what is set up there. */
import { Fragment, useEffect, useState, type FormEvent } from "react";
import {
  Disclosure,
  EntryList,
  ListEntry,
  ListHead,
  Notice,
  SAVE_BAR_TEXTS_DE,
  SAVE_BAR_TEXTS_EN,
  SWITCH_TEXTS_DE,
  SWITCH_TEXTS_EN,
  SaveBar,
  Switch,
  Tag,
  useDraft,
} from "@basis-app/ui";
import { PageHead, type Texts } from "@basis-app/workbench";
import {
  EVERY,
  MINUTES,
  type Options,
  type Selection,
  type System,
  type SystemChoice,
  toSlug,
} from "../shared/watch.ts";
import { changed, send, useWatch } from "./home.ts";
import { Lookups } from "./Lookups.tsx";
import { HOUR, hoursText, limitIn, ValueName, valueText } from "./parts.tsx";

const OPTIONS = "options";
const barTexts = ({ language }: Texts) =>
  language.startsWith("de") ? SAVE_BAR_TEXTS_DE : SAVE_BAR_TEXTS_EN;
const switchTexts = ({ language }: Texts) =>
  language.startsWith("de") ? SWITCH_TEXTS_DE : SWITCH_TEXTS_EN;

export function SystemList({
  texts: { t },
  current,
  hrefOf,
}: {
  readonly texts: Texts;
  readonly current?: string;
  readonly hrefOf: (id: string) => string;
}) {
  const { data, failed } = useWatch<Selection>("systems");
  return (
    <>
      <ListHead title={t("workbench.area.monitoring.name")} lead={t("monitoring.lead")} />
      {failed && <Notice tone="bad">{t("status.failed")}</Notice>}
      {data && (
        <EntryList label={t("workbench.area.monitoring.name")}>
          <ListEntry
            title={t("monitoring.options")}
            sub={t("monitoring.options-sub", { minutes: data.options.minutes })}
            current={current === OPTIONS}
            href={hrefOf(OPTIONS)}
          />
          {data.systems.map((system) => (
            <ListEntry
              key={system.id}
              title={system.name}
              sub={
                system.watch
                  ? t("monitoring.watched", {
                      on: system.items.filter((i) => i.watch).length,
                      all: system.items.length,
                    })
                  : t("monitoring.off")
              }
              current={current === system.id}
              href={hrefOf(system.id)}
            />
          ))}
        </EntryList>
      )}
    </>
  );
}

export function MonitoringPage({
  texts,
  id,
  narrow,
}: {
  readonly texts: Texts;
  readonly id?: string;
  readonly narrow: boolean;
}) {
  const { t } = texts;
  const { data } = useWatch<Selection>("systems");
  if (!data) return <p className="app-quiet">{t("status.loading")}</p>;
  if (id === OPTIONS) return <OptionsForm texts={texts} narrow={narrow} saved={data.options} />;
  const system = data.systems.find((s) => s.id === id);
  if (system)
    return (
      <SystemForm key={id} texts={texts} narrow={narrow} system={system} services={data.services} />
    );
  if (id) return <Notice tone="warn">{t("status.gone")}</Notice>;
  return (
    <p className="app-quiet">{t(data.systems.length ? "monitoring.pick" : "monitoring.empty")}</p>
  );
}

/** Saves a form, says so when it fails. */
function useSaving(path: string) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  return {
    busy,
    error,
    async save(body: unknown) {
      setBusy(true);
      try {
        await send("PUT", path, body);
        setError(false);
        changed();
        return true;
      } catch {
        setError(true);
        return false;
      } finally {
        setBusy(false);
      }
    },
  };
}

/** 5 January 2026 was a Monday. */
const weekdayName = (day: number, language: string) =>
  new Intl.DateTimeFormat(language, { weekday: "long", timeZone: "UTC" }).format(
    Date.UTC(2026, 0, 4 + day),
  );

function OptionsForm({
  texts,
  narrow,
  saved: loaded,
}: {
  readonly texts: Texts;
  readonly narrow: boolean;
  readonly saved: Options;
}) {
  const { t } = texts;
  const [saved, setSaved] = useState(loaded);
  const [form, setForm] = useState(loaded);
  const { busy, error, save } = useSaving("options");
  const draft = useDraft(saved, form, { isNew: false, reset: () => setForm(saved) });
  const fits =
    Number.isInteger(form.minutes) &&
    form.minutes >= MINUTES.min &&
    form.minutes <= MINUTES.max &&
    form.at !== "";
  /** A time of day is meant by the clock of the person who sets it. */
  const setPlan = (plan: Partial<Options>) =>
    setForm({ ...form, zone: Intl.DateTimeFormat().resolvedOptions().timeZone, ...plan });
  return (
    <>
      <form
        className="app-form"
        onKeyDown={draft.onKeyDown}
        onSubmit={(event) => {
          event.preventDefault();
          void save(form).then((ok) => ok && setSaved(form));
        }}
      >
        <PageHead
          title={t("monitoring.options")}
          over={t("workbench.area.monitoring.name")}
          narrow={narrow}
          texts={texts}
          help={false}
        />
        {error && <Notice tone="bad">{t("monitoring.wrong")}</Notice>}
        <label className="app-field">
          <span>{t("monitoring.minutes")}</span>
          <input
            type="number"
            min={MINUTES.min}
            max={MINUTES.max}
            required
            value={Number.isNaN(form.minutes) ? "" : form.minutes}
            onChange={(event) => setForm({ ...form, minutes: event.target.valueAsNumber })}
          />
          <small className="app-quiet">{t("monitoring.minutes-hint")}</small>
        </label>
        <Switch
          label={t("monitoring.look-up")}
          hint={t("monitoring.look-up-hint")}
          checked={form.lookUp}
          onChange={(lookUp) => setForm({ ...form, lookUp })}
          texts={switchTexts(texts)}
        />
        {form.lookUp && (
          <div className="app-plan">
            <label className="app-field">
              <span>{t("monitoring.every")}</span>
              <select
                value={form.every}
                onChange={(event) => {
                  const every = EVERY.find((hours) => hours === Number(event.target.value));
                  if (every !== undefined) setPlan({ every });
                }}
              >
                {EVERY.map((hours) => (
                  <option key={hours} value={hours}>
                    {t(`monitoring.every-${String(hours)}`)}
                  </option>
                ))}
              </select>
            </label>
            {form.every === 168 && (
              <label className="app-field">
                <span>{t("monitoring.weekday")}</span>
                <select
                  value={form.weekday}
                  onChange={(event) => setPlan({ weekday: Number(event.target.value) })}
                >
                  {[1, 2, 3, 4, 5, 6, 7].map((day) => (
                    <option key={day} value={day}>
                      {weekdayName(day, texts.language)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {form.every !== 0 && (
              <label className="app-field">
                <span>{t("monitoring.at")}</span>
                <input
                  type="time"
                  required
                  value={form.at}
                  onChange={(event) => setPlan({ at: event.target.value })}
                />
                <small className="app-quiet">
                  {t(form.every < 24 ? "monitoring.at-hint-hours" : "monitoring.at-hint", {
                    zone: form.zone,
                    hours: form.every,
                  })}
                </small>
              </label>
            )}
          </div>
        )}
        <SaveBar
          draft={draft}
          item={t("monitoring.options")}
          texts={barTexts(texts)}
          busy={busy}
          invalid={!fits}
        />
      </form>
      <Lookups texts={texts} on={saved.lookUp} plan={saved} />
    </>
  );
}

const choiceOf = ({ watch, address, items, values }: System): SystemChoice => ({
  watch,
  address,
  items: items.map(({ key, watch: on, mayBeOff, service }) => ({
    key,
    watch: on,
    mayBeOff,
    service,
  })),
  values: values.map(({ key, watch: on, min, max, is }) => ({ key, watch: on, min, max, is })),
});

/** With a text of its own in `monitoring.about.*`; any other package gets the general one. */
const EXPLAINED = new Set([
  "adguard_home",
  "docker",
  "fritzbox",
  "github",
  "home_assistant",
  "omada",
]);

/** What is checked here, what for, and what it can report. */
function About({ system, t }: { readonly system: System; readonly t: Texts["t"] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="app-about">
      <p>
        {EXPLAINED.has(system.package)
          ? t(`monitoring.about.${system.package}`)
          : t("monitoring.about-other", { name: system.name })}
      </p>
      {system.reports.length > 0 && (
        <>
          <Disclosure
            framed
            open={open}
            onToggle={() => setOpen(!open)}
            controls="app-reports"
            hint={
              system.reports.length === 1
                ? t("monitoring.reports-one")
                : t("monitoring.reports-count", { count: system.reports.length })
            }
          >
            {t("monitoring.reports")}
          </Disclosure>
          <ul id="app-reports" className="ba-disclosure-body" hidden={!open}>
            {system.reports.map(({ name, means }) => (
              <li key={name}>
                <strong>{name}.</strong> {means}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function ItemNow({ item, t }: { readonly item: System["items"][number]; readonly t: Texts["t"] }) {
  const more = item.off ? t("part.off") : item.trouble;
  return (
    <>
      <Tag tone={item.light} dot small>
        {t(`light.${item.light}`)}
      </Tag>
      {item.known && <Tag small>{t("part.known")}</Tag>}
      {more && <div className="app-quiet app-small">{more}</div>}
    </>
  );
}

function SystemForm({
  texts,
  narrow,
  system,
  services,
}: {
  readonly texts: Texts;
  readonly narrow: boolean;
  readonly system: System;
  readonly services: Selection["services"];
}) {
  const { t } = texts;
  const [saved, setSaved] = useState(() => choiceOf(system));
  const [form, setForm] = useState(saved);
  const { busy, error, save } = useSaving(`systems/${system.id}`);
  const draft = useDraft(saved, form, { isNew: false, reset: () => setForm(saved) });
  const items = new Map(form.items.map((item) => [item.key, item]));
  const values = new Map(form.values.map((value) => [value.key, value]));
  const setItem = (key: string, change: Partial<SystemChoice["items"][number]>) =>
    setForm({ ...form, items: form.items.map((i) => (i.key === key ? { ...i, ...change } : i)) });
  const setValue = (key: string, change: Partial<SystemChoice["values"][number]>) =>
    setForm({ ...form, values: form.values.map((v) => (v.key === key ? { ...v, ...change } : v)) });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void save(form).then((ok) => ok && setSaved(form));
  };
  const containers = system.items.some((item) => item.kind === "container");
  const off = !form.watch;
  // Nothing of it is fine: then it gives no values either.
  const unread = system.items.some((item) => item.light === "good")
    ? undefined
    : system.items.find((item) => item.trouble)?.trouble;
  // Who comes from a fault lands at its entry. The browser cannot: the table was not there yet.
  useEffect(() => {
    const row = document.getElementById(window.location.hash.slice(1));
    if (!row) return;
    row.classList.add("app-table__here");
    row.scrollIntoView({ block: "center" });
    row.querySelector<HTMLElement>("button, input, select")?.focus({ preventScroll: true });
  }, []);
  const onOff = switchTexts(texts);
  // "May be off: Off" would puzzle.
  const yesNo = { ...onOff, on: t("monitoring.yes"), off: t("monitoring.no") };

  // New since the form was opened, or of an entry that is gone.
  const lost = system.values.filter((value) => !items.has(value.at));
  const valueTable = (name: string, rows: System["values"]) => (
    <table className="app-table" aria-label={t("monitoring.values-of", { name })}>
      <thead>
        <tr>
          <th scope="col">{t("value.name")}</th>
          <th scope="col">{t("value.now")}</th>
          <th scope="col">{t("monitoring.watch")}</th>
          {rows.every(({ value }) => typeof value === "boolean") ? (
            <th scope="col" colSpan={2}>
              {t("value.normal")}
            </th>
          ) : (
            <>
              <th scope="col">{t("monitoring.min")}</th>
              <th scope="col">{t("monitoring.max")}</th>
            </>
          )}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const own = values.get(row.key);
          if (!own) return null;
          const idle = off || items.get(row.of)?.watch === false;
          const hours = row.unit === "s";
          const unit = hours ? hoursText(texts.language) : row.unit;
          const limit = (which: "min" | "max", usual: number | null) => {
            const typed = own[which];
            return (
              typeof row.value === "number" && (
                <span className="ba-unit">
                  <input
                    type="number"
                    step="any"
                    aria-label={`${row.name}: ${t(`monitoring.${which}`)}${unit ? ` (${unit})` : ""}`}
                    placeholder={
                      usual === null ? "" : limitIn(usual, row.unit).toLocaleString(texts.language)
                    }
                    disabled={idle || !own.watch}
                    value={typed === null ? "" : limitIn(typed, row.unit)}
                    onChange={(event) =>
                      setValue(row.key, {
                        [which]:
                          event.target.value === ""
                            ? null
                            : event.target.valueAsNumber * (hours ? HOUR : 1),
                      })
                    }
                  />
                  {unit && <span aria-hidden="true">{unit}</span>}
                </span>
              )
            );
          };
          return (
            <tr key={row.key} id={toSlug(row.key)}>
              <th scope="row">
                <ValueName name={row.name} link={row.link} t={t} />
              </th>
              <td>
                {valueText(row.value, row.unit, texts)}{" "}
                {row.odd && (
                  <Tag tone="warn" dot small>
                    {t("light.warn")}
                  </Tag>
                )}
                {row.updates && (
                  <div className="app-quiet app-small">{t("monitoring.updates")}</div>
                )}
              </td>
              <td>
                <Switch
                  hideLabel
                  label={`${row.name}: ${t("monitoring.watch")}`}
                  texts={onOff}
                  checked={own.watch}
                  disabled={idle}
                  onChange={(watch) => setValue(row.key, { watch })}
                />
              </td>
              {typeof row.value === "boolean" || row.usualIs !== null || own.is !== null ? (
                <td colSpan={2}>
                  <label className="app-normal">
                    <span>{t("monitoring.is")}</span>
                    <select
                      aria-label={`${row.name}: ${t("monitoring.is")}`}
                      value={own.is === null ? "" : String(own.is)}
                      disabled={idle || !own.watch}
                      onChange={({ target: { value } }) =>
                        setValue(row.key, { is: value === "" ? null : value === "true" })
                      }
                    >
                      <option value="">
                        {row.usualIs === null
                          ? t("monitoring.is-any")
                          : t("monitoring.usual", {
                              name: row.usualIs ? yesNo.on : yesNo.off,
                            })}
                      </option>
                      <option value="true">{yesNo.on}</option>
                      <option value="false">{yesNo.off}</option>
                    </select>
                  </label>
                </td>
              ) : (
                <>
                  <td>{limit("min", row.usualMin)}</td>
                  <td>{limit("max", row.usualMax)}</td>
                </>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );

  return (
    <form onSubmit={submit} onKeyDown={draft.onKeyDown}>
      <PageHead
        title={system.name}
        over={t("workbench.area.monitoring.name")}
        narrow={narrow}
        texts={texts}
        help={false}
      />
      {error && <Notice tone="bad">{t("monitoring.wrong")}</Notice>}
      <Switch
        label={t("monitoring.watch-system")}
        texts={onOff}
        checked={form.watch}
        onChange={(watch) => setForm({ ...form, watch })}
      />
      <About system={system} t={t} />
      <h2 className="app-title">{t("monitoring.entries")}</h2>
      <p className="app-quiet app-lead">
        {t("monitoring.entries-lead")}
        {system.values.length > 0 && ` ${t("monitoring.values-lead")}`}
      </p>
      <div className="app-scroll">
        <table className="app-table">
          <thead>
            <tr>
              <th scope="col">{t("monitoring.entry")}</th>
              <th scope="col">{t("monitoring.now")}</th>
              <th scope="col">{t("monitoring.watch")}</th>
              {containers && <th scope="col">{t("monitoring.may-be-off")}</th>}
              <th scope="col">{t("monitoring.service")}</th>
            </tr>
          </thead>
          <tbody>
            {system.items.map((item) => {
              const { key, name, kind, usual, alone } = item;
              const own = items.get(key);
              // New since the form was opened.
              if (!own) return null;
              const rows = system.values.filter((value) => value.at === key);
              return (
                <Fragment key={key}>
                  <tr id={toSlug(key)} {...(rows.length ? { className: "app-table__more" } : {})}>
                    <th scope="row">{name}</th>
                    <td>
                      <ItemNow item={item} t={t} />
                    </td>
                    <td>
                      <Switch
                        hideLabel
                        label={`${name}: ${t("monitoring.watch")}`}
                        texts={onOff}
                        checked={own.watch}
                        disabled={off}
                        onChange={(watch) => setItem(key, { watch })}
                      />
                    </td>
                    {containers && (
                      <td>
                        {kind === "container" && (
                          <Switch
                            hideLabel
                            label={`${name}: ${t("monitoring.may-be-off")}`}
                            texts={yesNo}
                            checked={own.mayBeOff}
                            disabled={off || !own.watch}
                            onChange={(mayBeOff) => setItem(key, { mayBeOff })}
                          />
                        )}
                      </td>
                    )}
                    <td>
                      <select
                        aria-label={`${name}: ${t("monitoring.service")}`}
                        value={own.service}
                        disabled={off || !own.watch}
                        onChange={(event) => setItem(key, { service: event.target.value })}
                      >
                        <option value="">{t("monitoring.usual", { name: usual })}</option>
                        {alone && <option value={alone}>{t("monitoring.alone")}</option>}
                        {services.map((service) => (
                          <option key={service.id} value={service.id}>
                            {service.name}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                  {rows.length > 0 && (
                    <tr>
                      <td colSpan={containers ? 5 : 4} className="app-table__values">
                        {valueTable(name, rows)}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      {system.values.length === 0 && (
        <p className="app-quiet app-lead">
          {unread ? t("monitoring.values-unread", { why: unread }) : t("monitoring.values-none")}
        </p>
      )}
      {lost.length > 0 && (
        <>
          <h2 className="app-title">{t("monitoring.values")}</h2>
          <div className="app-scroll">{valueTable(system.name, lost)}</div>
        </>
      )}
      {(!system.usualAddress || saved.address) && (
        <div className="app-form app-address">
          <label className="app-field">
            <span>{t("monitoring.address")}</span>
            <input
              type="url"
              maxLength={500}
              placeholder={system.knownAddress || system.usualAddress || "https://"}
              value={form.address}
              onChange={(event) => setForm({ ...form, address: event.target.value })}
            />
            <small className="app-quiet">
              {t(system.knownAddress ? "monitoring.address-known" : "monitoring.address-hint", {
                name: system.name,
                address: system.knownAddress,
              })}
            </small>
          </label>
        </div>
      )}
      <SaveBar draft={draft} item={system.name} texts={barTexts(texts)} busy={busy} />
    </form>
  );
}
