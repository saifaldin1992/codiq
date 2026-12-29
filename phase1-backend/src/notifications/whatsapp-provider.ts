/**
 * ق-551 — who carries a WhatsApp message from the platform's own number. The outbox talks to
 * `WhatsAppProvider` only.
 *
 * `CODIQ_WHATSAPP_PROVIDER` chooses it. Unset, nothing goes by WhatsApp. `fake` is the sandbox;
 * production refuses to start with it (config/session-weakness.ts). The company's own is one more
 * sender here, and finds the template approved for `event`.
 */
import { demoModeFromEnv } from "../config.js";
import type { ProviderResult } from "./notification-provider.js";

interface WhatsAppMessage {
  /** The number, with its country's code. */
  to: string;
  event: string;
  body: string;
  /** One message, however many times it is tried. */
  key: string;
}

interface WhatsAppProvider {
  readonly name: string;
  send(message: WhatsAppMessage): Promise<ProviderResult>;
}

/** What the sandbox answers to a number that ends so; the last three no retry would help. */
const ENDINGS: Record<string, { code: string; final?: true }> = {
  "0001": { code: "TIMEOUT" },
  "0002": { code: "RATE_LIMIT" },
  "0003": { code: "5XX" },
  "0004": { code: "INVALID_RECIPIENT", final: true },
  "0005": { code: "INVALID_TEMPLATE", final: true },
  "0006": { code: "AUTH_FAILURE", final: true },
};

export const sandboxSent: WhatsAppMessage[] = [];
const sandbox: WhatsAppProvider = {
  name: "whatsapp-sandbox",
  async send(message) {
    const refusal = ENDINGS[message.to.slice(-4)];
    if (refusal)
      return { ok: false, outcome: `whatsapp_failed:${refusal.code}`, final: refusal.final };
    sandboxSent.push(message);
    return { ok: true, outcome: "whatsapp_accepted" };
  },
};

/** Null while nobody is tied, and on a demo server, which writes to nobody. */
export function whatsappProvider(env: NodeJS.ProcessEnv = process.env): WhatsAppProvider | null {
  const chosen = env.CODIQ_WHATSAPP_PROVIDER?.trim() ?? "";
  if (!chosen || demoModeFromEnv(env)) return null;
  if (chosen === "fake") return sandbox;
  throw new Error(`Unknown CODIQ_WHATSAPP_PROVIDER: ${chosen}`);
}
