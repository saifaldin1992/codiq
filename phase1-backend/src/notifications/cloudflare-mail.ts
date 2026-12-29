/**
 * ق-549 — Cloudflare Email Service, over its REST API, as the second sender (`second-sender.ts`).
 *
 * It knows no key that names a message, so a message is handed to it once per attempt, and only
 * after the first sender said it did not take it. Its answer is per address: a message it accepted
 * can still have been returned by the recipient's own server.
 */
import type { EmailMessage } from "./email-message.js";
import { senderFrom } from "./mail-headers.js";
import type { NotificationProvider, ProviderResult } from "./notification-provider.js";

interface CloudflareMailSettings {
  token: string;
  accountId: string;
  from: string;
}

/** Its token and its account, both written for this alone; the sender's address is the first's. */
export function cloudflareMailSettingsFromEnv(
  env: NodeJS.ProcessEnv = process.env
): CloudflareMailSettings | null {
  const token = env.CODIQ_CF_MAIL_API_TOKEN?.trim();
  const accountId = env.CODIQ_CF_MAIL_ACCOUNT_ID?.trim();
  const from = env.CODIQ_CF_MAIL_FROM?.trim() || env.CODIQ_MAIL_FROM?.trim();
  return token && accountId && from ? { token, accountId, from: senderFrom(from, env) } : null;
}

interface Answer {
  success?: boolean;
  errors?: { message?: unknown }[];
  result?: { permanent_bounces?: string[]; suppressed_recipients?: string[] } | null;
}

const API = "https://api.cloudflare.com/client/v4";
const PATIENCE_MS = 10_000;

export class CloudflareEmailProvider implements NotificationProvider {
  readonly name = "cloudflare-email";
  private readonly settings: CloudflareMailSettings;

  constructor(settings: CloudflareMailSettings) {
    this.settings = settings;
  }

  private ask(path: string, init: RequestInit = {}) {
    return fetch(`${API}${path}`, {
      ...init,
      // The provider API never redirects; following one would carry the token with it.
      redirect: "error",
      headers: {
        authorization: `Bearer ${this.settings.token}`,
        "content-type": "application/json",
      },
      signal: AbortSignal.timeout(PATIENCE_MS),
    });
  }

  private get account() {
    return `/accounts/${encodeURIComponent(this.settings.accountId)}`;
  }

  async sendEmail(message: EmailMessage): Promise<ProviderResult> {
    try {
      const response = await this.ask(`${this.account}/email/sending/send`, {
        method: "POST",
        body: JSON.stringify({
          from: sender(this.settings.from),
          to: message.to,
          subject: message.subject,
          text: message.body,
          ...(message.html ? { html: message.html } : {}),
          ...(message.replyTo ? { reply_to: message.replyTo } : {}),
        }),
      });
      const answer = (await response.json().catch(() => null)) as Answer | null;
      if (!response.ok || answer?.success === false)
        return { ok: false, outcome: `cloudflare_failed:${response.status}:${reason(answer)}` };
      const { permanent_bounces: returned = [], suppressed_recipients: stopped = [] } =
        answer?.result ?? {};
      if (returned.length + stopped.length > 0)
        return { ok: false, outcome: "cloudflare_returned", final: true };
      return { ok: true, outcome: "cloudflare_accepted" };
    } catch (error) {
      const name = error instanceof Error ? error.name : "HTTP_ERROR";
      return { ok: false, outcome: `cloudflare_failed:${name}` };
    }
  }

  /** The token is alive, without sending: an account's own token, or a person's. */
  async verifyTransport(): Promise<{ ok: true } | { ok: false; error: unknown }> {
    try {
      const own = await this.ask(`${this.account}/tokens/verify`);
      if (own.ok || (await this.ask("/user/tokens/verify")).ok) return { ok: true };
      return { ok: false, error: new Error(`HTTP ${own.status}: the token was refused.`) };
    } catch (error) {
      return { ok: false, error };
    }
  }

  async sendSms(): Promise<ProviderResult> {
    return { ok: false, outcome: "sms_not_configured" };
  }
}

/** «كودك <noreply@…>» as the two fields this API takes. */
function sender(from: string) {
  const [, name, address] = /^(.*)<([^<>]+)>$/.exec(from) ?? [];
  if (!address) return from;
  const shown = name.trim().replace(/^"(.*)"$/, "$1");
  return shown ? { address: address.trim(), name: shown } : address.trim();
}

/** `email.sending.error.throttled` → `throttled`: its own code, never a body. */
function reason(answer: Answer | null) {
  const said = answer?.errors?.[0]?.message;
  const code = typeof said === "string" ? said.replace("email.sending.error.", "") : "";
  return /^[a-z0-9_.]{1,60}$/.test(code) ? code : "error";
}
