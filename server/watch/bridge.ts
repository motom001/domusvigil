/**
 * Keeps MQTT up to date through CustosHome: sends the report with every change and at least every five minutes, and
 * announces the device in Home Assistant. What does not arrive is not kept: the next try sends what holds then.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import type { Logger, Store } from "@basis-app/workbench/server";
import {
  type MqttChoice,
  type MqttState,
  type MqttTrouble,
  SEND_MINUTES,
} from "../../shared/mqtt.ts";
import { HomeError } from "./custoshome.ts";
import type { Hands } from "./hands.ts";
import { type Announced, FAREWELL, announce } from "./home-assistant.ts";
import { type Message, type Report, gistOf, messagesOf } from "./report.ts";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const EVERY = SEND_MINUTES * MINUTE;
/** Changes that come together go out together. */
const SOON = SECOND / 2;
/** Home Assistant listens to a part only after its announcement, so the values come once more. */
const AFTER_NEWS = 10 * SECOND;
/** The announcement stays in the broker; once a day it is sent anew, in case it was lost there. */
const ANNOUNCE_AGAIN = 24 * HOUR;
/** What CustosHome would ask a person about is not tried every few minutes. */
const AFTER_ASKED = HOUR;
/** What the key may do is read again this often. */
const HANDS_MS = HOUR;

const CHOICE = "watch.mqtt";
const ANNOUNCED = "watch.mqtt-announced";

interface Kept extends MqttChoice {
  /** Of the person who chose: names and reasons are written in it. */
  readonly language: string;
}
const USUAL: Kept = { on: false, homeAssistant: false, language: "en" };

export function createBridge(options: {
  readonly store: Store;
  readonly logger: Logger;
  readonly clock: () => number;
  readonly version: string;
  readonly address?: string;
  /** The report of now. */
  readonly read: (language: string) => Promise<Report>;
  /** The way through CustosHome, with a name for the connection; null without one. */
  readonly through: () => Promise<{ readonly hands: Hands; readonly id: string } | null>;
  /** Writes one after the other, and not at all after the end. */
  readonly inTurn: <T>(work: () => Promise<T>) => Promise<T>;
}) {
  const { store, logger, clock, version, address, read, through, inTurn } = options;
  const iso = () => new Date(clock()).toISOString();
  // What is sent later belongs to nobody, whoever set the timer.
  const byItself = AsyncLocalStorage.snapshot();
  let started = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running: Promise<void> | null = null;
  let again = false;
  let way: { readonly hands: Hands; readonly id: string; readonly until: number } | null = null;
  let sent = { at: null as string | null, count: 0, gist: "" };
  let trouble: MqttState["trouble"];
  let fails = 0;
  let due = 0;
  let notBefore = 0;
  let announcedAt = -Infinity;

  const choice = async (): Promise<Kept> => ({ ...USUAL, ...(await store.get<Kept>(CHOICE)) });
  const announced = async () => (await store.get<Announced>(ANNOUNCED)) ?? null;

  function plan(ms: number) {
    clearTimeout(timer);
    if (!started) return;
    timer = setTimeout(() => void byItself(send), ms);
    timer.unref();
  }

  async function wayNow() {
    const now = await through();
    if (!now) way = null;
    else if (way?.id !== now.id || clock() >= way.until)
      way = { ...now, until: clock() + HANDS_MS };
    return way;
  }

  function failed(why: MqttTrouble, says?: string) {
    way = null;
    if (trouble?.why !== why)
      logger.warn(`MQTT: the values do not arrive (${why})`, says ? { says } : {});
    trouble = {
      why,
      since: trouble?.since ?? iso(),
      ...(says ? { says } : {}),
    };
    if (why === "asks") notBefore = clock() + AFTER_ASKED;
    plan(why === "asks" ? AFTER_ASKED : Math.min(EVERY, 30 * SECOND * 2 ** fails));
    fails += 1;
  }

  async function round(now: boolean) {
    const [wish, known, out] = [await choice(), await announced(), await wayNow()];
    if (!out || (!wish.on && !known)) {
      trouble = undefined;
      return;
    }
    if (!now && clock() < notBefore) return plan(notBefore - clock());

    // Apart from the values: when it is turned down, CustosHome sends nothing of the same call.
    const news: Message[] = [];
    const values: Message[] = [];
    let gist = "";
    let next: { readonly to: Announced | null } | undefined;
    if (wish.on) {
      const report = await read(wish.language);
      gist = gistOf(report);
      if (wish.homeAssistant) {
        const about = { version, language: wish.language, ...(address ? { address } : {}) };
        const { message, announced: to, isNew } = announce(report, known, about);
        if (isNew || clock() - announcedAt >= ANNOUNCE_AGAIN) {
          news.push(message);
          next = { to };
        }
      }
      if (!now && !next && !trouble && gist === sent.gist && clock() < due)
        return plan(due - clock());
      values.push(...messagesOf(report));
    }
    if (known && !(wish.on && wish.homeAssistant)) {
      news.push(FAREWELL);
      next = { to: null };
    }

    const refused: { readonly topic: string; readonly says: string }[] = [];
    try {
      for (const messages of [values, news]) {
        if (!messages.length) continue;
        const said = await out.hands.publish(messages);
        if (said.is !== "sent") return failed(said.is, "says" in said ? said.says : undefined);
        refused.push(...said.refused);
        if (messages !== news || said.refused.length || !next) continue;
        const { to } = next;
        await inTurn(() => store.set(ANNOUNCED, to));
        announcedAt = to ? clock() : -Infinity;
        logger.info(to ? "Announced in Home Assistant" : "Signed off from Home Assistant");
      }
    } catch (error) {
      if (!(error instanceof HomeError)) throw error;
      return failed(error.why === "refused" ? "denied" : "unreachable");
    }
    const [first] = refused;
    if (first) return failed("refused", [first.topic, first.says].filter(Boolean).join(": "));
    if (trouble) logger.info("MQTT: the values arrive again", { since: trouble.since });
    else if (wish.on && !sent.at) logger.info(`MQTT: ${String(values.length)} values sent`);
    trouble = undefined;
    fails = 0;
    notBefore = 0;
    sent = { at: iso(), count: values.length, gist };
    due = clock() + EVERY;
    if (wish.on) plan(next?.to ? AFTER_NEWS : EVERY);
    // The values come once more then, though nothing is new.
    if (next?.to) due = clock() + AFTER_NEWS;
  }

  /** One after the other; who asks while one runs gets another one after it. */
  function send(now = false): Promise<void> {
    if (running) {
      again ||= now;
      if (!now) plan(SOON);
      return running;
    }
    running = (async () => {
      await round(now);
      while (again) {
        again = false;
        await round(true);
      }
    })()
      .catch((error: unknown) => {
        logger.error("MQTT: sending failed", { error: String(error) });
        plan(EVERY);
      })
      .finally(() => {
        running = null;
      });
    return running;
  }

  return {
    start() {
      started = true;
      plan(SOON);
    },
    stop() {
      started = false;
      again = false;
      clearTimeout(timer);
    },
    /** Something may be new. */
    nudge: () => plan(SOON),
    /** Sends at once, whatever was tried before. */
    send: () => send(true),
    async choose(given: MqttChoice, language: string) {
      await inTurn(() => store.set(CHOICE, { ...given, language } satisfies Kept));
      logger.info(
        `MQTT ${given.on ? "on" : "off"}, Home Assistant ${given.on && given.homeAssistant ? "on" : "off"}`,
      );
      way = null;
      await send(true);
    },
    async state(): Promise<MqttState> {
      const [{ on, homeAssistant }, known, out] = [
        await choice(),
        await announced(),
        await through(),
      ];
      return {
        on,
        homeAssistant,
        connected: out !== null,
        at: sent.at,
        count: sent.count,
        ...(trouble && (on || known) ? { trouble } : {}),
        announced: known !== null,
      };
    },
  };
}
export type Bridge = ReturnType<typeof createBridge>;
