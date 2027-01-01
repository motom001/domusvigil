/** The page's side of `/api/watch`: loads the state again and again, and tells everyone after a change. */
import { useCallback, useEffect, useMemo, useState } from "react";

const CHANGED = "app:watch";
const AGAIN_MS = 30_000;

export async function send<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(`/api/watch/${path}`, {
    method,
    ...(body === undefined
      ? {}
      : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
  });
  const answer = (response.status === 204 ? {} : await response.json()) as T & { error?: string };
  if (!response.ok) throw new Error(answer.error);
  return answer;
}

export const changed = () => window.dispatchEvent(new Event(CHANGED));

/** `fresh` keeps asking while the page is in sight; without it only after a change. */
export function useWatch<T>(path: string, fresh = false) {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    try {
      setData(await send<T>("GET", path));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [path]);
  useEffect(() => {
    void load();
    const inSight = () => {
      if (document.visibilityState === "visible") void load();
    };
    window.addEventListener(CHANGED, load);
    const timer = fresh ? setInterval(inSight, AGAIN_MS) : undefined;
    if (fresh) document.addEventListener("visibilitychange", inSight);
    return () => {
      window.removeEventListener(CHANGED, load);
      document.removeEventListener("visibilitychange", inSight);
      clearInterval(timer);
    };
  }, [load, fresh]);
  return { data, failed, load };
}

/** Saves a form, says so when it fails. */
export function useSaving(path: string) {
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

/** Times as people say them: "5 minutes ago", later the date. */
export function useTimes(language: string) {
  return useMemo(() => {
    const relative = new Intl.RelativeTimeFormat(language, { numeric: "auto" });
    const date = new Intl.DateTimeFormat(language, { dateStyle: "medium", timeStyle: "short" });
    const at = (iso: string) => date.format(new Date(iso));
    return {
      at,
      ago(iso: string) {
        const minutes = Math.round((Date.now() - Date.parse(iso)) / 60_000);
        if (minutes < 1) return relative.format(0, "second");
        if (minutes < 60) return relative.format(-minutes, "minute");
        return minutes < 24 * 60 ? relative.format(-Math.round(minutes / 60), "hour") : at(iso);
      },
    };
  }, [language]);
}
export type Times = ReturnType<typeof useTimes>;
