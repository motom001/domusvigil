// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createTexts } from "@basis-app/workbench";
import type { MqttState } from "../shared/mqtt.ts";
import { TEXTS } from "../shared/texts.ts";
import { InterfacePage } from "./Interface.tsx";
import { MqttPage } from "./Mqtt.tsx";

const at = "2026-01-10T12:00:00Z";
const texts = createTexts("de", TEXTS);
const off: MqttState = {
  on: false,
  homeAssistant: false,
  connected: true,
  at: null,
  count: 0,
  announced: false,
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the page MQTT", () => {
  const open = async (state: MqttState) => {
    const asked: [string, unknown][] = [];
    vi.stubGlobal("fetch", async (_: string, init?: RequestInit) => {
      if (init?.body) asked.push([init.method ?? "", JSON.parse(String(init.body))]);
      return Response.json(state);
    });
    render(<MqttPage texts={texts} narrow={false} />);
    await screen.findByRole("switch", { name: /^An MQTT senden/u });
    return asked;
  };

  it("offers Home Assistant only with MQTT, and saves both", async () => {
    const asked = await open(off);
    expect(screen.queryByRole("switch", { name: /Home Assistant/u })).toBeNull();
    fireEvent.click(screen.getByRole("switch", { name: /^An MQTT senden/u }));
    fireEvent.click(screen.getByRole("switch", { name: /Home Assistant/u }));
    fireEvent.click(screen.getByRole("button", { name: "MQTT speichern" }));
    await waitFor(() => expect(asked).toEqual([["PUT", { on: true, homeAssistant: true }]]));
  });

  it("says why nothing arrives, in the words of CustosHome as well", async () => {
    const trouble = { why: "refused", since: at, says: "a: not allowed" } as const;
    await open({ ...off, on: true, trouble });
    expect(screen.getByText(/CustosHome sagt: a: not allowed/u)).toBeTruthy();
  });
});

describe("the page of the reading interface", () => {
  it("shows a new key once", async () => {
    vi.stubGlobal("fetch", async (_: string, init?: RequestInit) =>
      Response.json(init?.method === "POST" ? { made: at, key: "dvk_made-up" } : { made: null }),
    );
    render(<InterfacePage texts={texts} narrow={false} />);
    fireEvent.click(await screen.findByRole("button", { name: "Schlüssel erstellen" }));
    const key = await screen.findByLabelText<HTMLInputElement>("API-Schlüssel");
    expect(key.value).toBe("dvk_made-up");
    cleanup();
    render(<InterfacePage texts={texts} narrow={false} />);
    await screen.findByRole("button", { name: "Schlüssel erstellen" });
    expect(screen.queryByLabelText("API-Schlüssel")).toBeNull();
  });
});
