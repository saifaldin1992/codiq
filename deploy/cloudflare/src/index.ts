/**
 * The Worker in front of the platform container.
 *
 * Every request — storefront, dashboards, API, every merchant's host name — is
 * forwarded unchanged (Host and CF-Connecting-IP included) to one of
 * `INSTANCES` container instances — except a picture or a hashed file somebody
 * near the visitor already asked for, which is answered here (near-visitor.ts).
 * The container is the ordinary Node server from the repository Dockerfile;
 * nothing in the app knows it runs here.
 *
 * Secrets live as Worker secrets (`wrangler secret put`) and are handed to the
 * container as environment variables at start. Only names on PASSTHROUGH cross
 * the boundary, so a binding added to the Worker never leaks into the app.
 */
import { Container } from "@cloudflare/containers";
import { forContainer, WATCH_HEADER } from "./forward";
import { anyInstance, instanceOf } from "./instances";
import { nearVisitor } from "./near-visitor";
import { readiness, resendMail, watchPlatform, type WatchState } from "./watch";

/** Every variable the app reads (see .env.example). */
const PASSTHROUGH = [
  // Messaging ر-د: the chat assistant's language model (read by the Anthropic SDK itself).
  "ANTHROPIC_API_KEY",
  "NODE_ENV",
  "CODIQ_PUBLIC_BASE_URL",
  // ق-402: the server's own role (codiq_app). The owner's address stays with the migrations.
  "CODIQ_POSTGRES_URL",
  "SESSION_JWT_SECRET",
  "SESSION_JWT_SECRET_PREVIOUS",
  "CODIQ_ENCRYPTION_KEY",
  "CODIQ_ENCRYPTION_KEY_PREVIOUS",
  "PRODUCT_S3_ENDPOINT",
  "PRODUCT_S3_REGION",
  "PRODUCT_S3_BUCKET",
  "PRODUCT_S3_ACCESS_KEY_ID",
  "PRODUCT_S3_SECRET_ACCESS_KEY",
  "PRODUCT_S3_FORCE_PATH_STYLE",
  // ق-347: how long a storage call may wait for an answer (default 30 s).
  "CODIQ_S3_REQUEST_TIMEOUT_MS",
  "CODIQ_MAIL_FROM",
  "CODIQ_SUPPORT_EMAIL",
  "CODIQ_RESEND_API_KEY",
  "CODIQ_RESEND_WEBHOOK_SECRET",
  // ق-549: the second mail sender. Unset, there is only the first.
  "CODIQ_CF_MAIL_API_TOKEN",
  "CODIQ_CF_MAIL_ACCOUNT_ID",
  "CODIQ_CF_MAIL_FROM",
  "CODIQ_SMTP_HOST",
  "CODIQ_SMTP_PORT",
  "CODIQ_SMTP_SECURE",
  "CODIQ_SMTP_USER",
  "CODIQ_SMTP_PASS",
  "CODIQ_SMTP_FROM",
  "CODIQ_TRUSTED_EDGE",
  "CODIQ_COOKIE_SECURE",
  "CODIQ_NOTIFICATIONS_WORKER",
  "CODIQ_NOTIFICATIONS_INTERVAL_MS",
  "CODIQ_VISIT_FLUSH_MS",
  "CODIQ_PULSE_KEEP_MS",
  "CODIQ_SHUTDOWN_GRACE_MS",
  "SENTRY_DSN",
  // ق-324: OpenTelemetry traces (off while the endpoint is unset).
  "CODIQ_OTEL_ENDPOINT",
  "CODIQ_OTEL_HEADERS",
  "CODIQ_OTEL_SAMPLE_RATIO",
  // ق-322: push notifications (off while either key is unset).
  "CODIQ_VAPID_PUBLIC_KEY",
  "CODIQ_VAPID_PRIVATE_KEY",
  "CODIQ_VAPID_SUBJECT",
  // Tests only: ignored when NODE_ENV is production (endpoint.ts).
  "CODIQ_PUSH_TEST_HOST",
  // Tests only: ignored when NODE_ENV is production (store-webhooks/address.ts).
  "CODIQ_WEBHOOK_TEST_HOST",
  // Tests only: ignored when NODE_ENV is production (meta-purchases/send.ts).
  "CODIQ_META_TEST_URL",
  // ق-334: merchants' own domains through Cloudflare for SaaS (off while any is unset).
  "CODIQ_CUSTOM_DOMAIN_TARGET",
  "CODIQ_CF_SAAS_ZONE_ID",
  "CODIQ_CF_SAAS_API_TOKEN",
  // Tests only: ignored when NODE_ENV is production (store-domains/cloudflare.ts).
  "CODIQ_CF_API_BASE",
  "CODIQ_ABANDONED_CART_SCAN_INTERVAL_MS",
  "CODIQ_ALLOW_OWNER_REGISTRATION",
  "CODIQ_ALLOW_TEST_SWITCHES",
  "CODIQ_ASSISTANT_MODEL",
  "CODIQ_ASSISTANT_SHARE",
  "CODIQ_DATABASE_PLAINTEXT_OK",
  "CODIQ_DEMO_MODE",
  "CODIQ_ENFORCE_HTTPS",
  "CODIQ_HEALTH_WATCH_INTERVAL_MS",
  "CODIQ_IDENTITY_SWEEP_INTERVAL_MS",
  "CODIQ_JOB_TICK_MS",
  "CODIQ_LOG_LEVEL",
  "CODIQ_MAINTENANCE_TICK_INTERVAL_MS",
  "CODIQ_MAP_MAX_ZOOM",
  "CODIQ_MAP_TILE_ATTRIBUTION",
  "CODIQ_MAP_TILE_URL",
  "CODIQ_MARKET_METRICS_INTERVAL_MS",
  "CODIQ_MERCHANT_DIGEST_SCAN_INTERVAL_MS",
  "CODIQ_PARTNER_APP_ID",
  "CODIQ_PARTNER_APP_NAME",
  "CODIQ_PARTNER_APP_PAY_URL",
  "CODIQ_PARTNER_APP_SECRET",
  "CODIQ_MARKET_OPEN",
  "CODIQ_PAYMENTS_PROVIDER",
  "CODIQ_WHATSAPP_PROVIDER",
  "CODIQ_PHONE_CODES_PROVIDER",
  "CODIQ_PAYMENTS_WEBHOOK_SECRET",
  "CODIQ_RELEASE",
  "CODIQ_RESERVATION_EXPIRY_INTERVAL_MS",
  "CODIQ_RESTOCK_SCAN_INTERVAL_MS",
  "CODIQ_RETENTION_SWEEP_INTERVAL_MS",
  "CODIQ_SEARCH_ENGINE",
  "CODIQ_SMTP_FAMILY",
  "CODIQ_TRASH_PURGE_INTERVAL_MS",
  "CODIQ_TRIAL_EXPIRY_SCAN_INTERVAL_MS",
  "CODIQ_BILLING_SCAN_INTERVAL_MS",
  "CODIQ_UNREAD_MAIL_INTERVAL_MS",
] as const;

type PassthroughName = (typeof PASSTHROUGH)[number];

export interface Env extends Partial<Record<PassthroughName, string>> {
  PLATFORM: DurableObjectNamespace<PlatformContainer>;
  /** How many instances requests are spread across. Must not exceed `max_instances`. */
  INSTANCES?: string;
  /** ق-527: who is mailed when the platform is down. The watch is off while it is unset. */
  CODIQ_ALERT_EMAIL?: string;
}

function containerEnv(env: Env): Record<string, string> {
  const out: Record<string, string> = { PORT: "3000" };
  for (const name of PASSTHROUGH) {
    const value = env[name];
    if (typeof value === "string" && value !== "") out[name] = value;
  }
  return out;
}

export class PlatformContainer extends Container<Env> {
  defaultPort = 3000;
  /**
   * Idle instances stop after this long. The cron below keeps instance-0 awake,
   * so its notification worker keeps draining the outbox and retries on time.
   */
  sleepAfter = "15m";
  /** The app has no `/ping`; `/api/health` answers as soon as the process listens. */
  pingEndpoint = "localhost/api/health";

  // eslint-disable-next-line @typescript-eslint/no-empty-object-type -- the Container base class is typed DurableObjectState<{}>
  constructor(ctx: DurableObjectState<{}>, env: Env) {
    super(ctx, env);
    this.envVars = containerEnv(env);
  }

  /** ق-527: what the watch remembers from one look to the next, beside the container. */
  watchState(): Promise<WatchState | undefined> {
    return this.ctx.storage.get<WatchState>(WATCH_STATE);
  }

  keepWatchState(state: WatchState): Promise<void> {
    return this.ctx.storage.put(WATCH_STATE, state);
  }
}

const WATCH_STATE = "codiq.watch";
const READY = "http://localhost/api/ready";

function ownerMail(env: Env) {
  const { CODIQ_RESEND_API_KEY: key, CODIQ_MAIL_FROM: from, CODIQ_ALERT_EMAIL: to } = env;
  return key && from && to ? resendMail({ key, from, to }) : null;
}

function instanceCount(env: Env): number {
  const parsed = Number(env.INSTANCES ?? 2);
  return Number.isInteger(parsed) && parsed >= 1 ? parsed : 2;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const fromServer = () =>
      anyInstance(env.PLATFORM, instanceCount(env)).fetch(forContainer(request));
    // ق-430: a picture already seen from here is answered here.
    return nearVisitor(request, caches.default, fromServer, (work) => ctx.waitUntil(work));
  },

  /**
   * Every five minutes: wake (or keep awake) instance-0. A request renews the
   * container's activity, so with `sleepAfter = 15m` it never sleeps, and the
   * notification worker inside it is always running. `/api/ready` also checks
   * the database; ق-527: when it does not answer twice running, the owner is mailed.
   */
  async scheduled(
    _controller: ScheduledController,
    env: Env,
    ctx: ExecutionContext
  ): Promise<void> {
    const primary = instanceOf(env.PLATFORM);
    const ask = readiness((signal) =>
      primary.fetch(new Request(READY, { signal, headers: { [WATCH_HEADER]: "1" } }))
    );
    const look = async () => {
      const wrong = await ask();
      if (wrong) console.error(`keep-warm: /api/ready: ${wrong}`);
      return wrong;
    };
    const mail = ownerMail(env);
    if (!mail) {
      ctx.waitUntil(look());
      return;
    }
    const memory = {
      read: () => primary.watchState(),
      write: (state: WatchState) => primary.keepWatchState(state),
    };
    ctx.waitUntil(watchPlatform({ look, memory, mail, now: Date.now() }));
  },
} satisfies ExportedHandler<Env>;
