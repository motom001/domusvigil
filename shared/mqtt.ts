/** What DomusVigil gives to other systems, over MQTT and over its reading interface: both pages read this. */

/** The switches of the page "MQTT". */
export interface MqttChoice {
  /** Send the values to MQTT, through CustosHome. */
  readonly on: boolean;
  /** Announce them to Home Assistant as well. */
  readonly homeAssistant: boolean;
}

/**
 * Why nothing arrives: CustosHome offers no tool for it to this key, would ask a person each time, offers several
 * connections, does not answer, turns the key down, or the broker did not take (all of) it.
 */
export type MqttTrouble =
  "missing" | "asks" | "several" | "unreachable" | "denied" | "unusable" | "refused";

export interface MqttState extends MqttChoice {
  /** There is a CustosHome to send through; a made-up home sends nothing. */
  readonly connected: boolean;
  /** When everything arrived the last time. */
  readonly at: string | null;
  /** So many messages that time. */
  readonly count: number;
  readonly trouble?: {
    readonly why: MqttTrouble;
    readonly since: string;
    /** In the words of CustosHome. */
    readonly says?: string;
  };
  /** Home Assistant knows the device. */
  readonly announced: boolean;
}

export interface InterfaceKey {
  /** When the key was made; null without one. */
  readonly made: string | null;
  /** Only in the answer that makes it. */
  readonly key?: string;
}

/** The values are sent this often at least, in minutes, and count as gone after three times that. */
export const SEND_MINUTES = 5;
export const EXPIRE_MINUTES = 15;
