/**
 * ق-527 — the platform's owner is mailed when the platform itself is down.
 *
 * The server cannot say that it is down: its alerts live in its own process and its own database.
 * This runs in the Worker, outside both, when the clock says to look (clock.ts). It asks
 * `/api/ready` (which asks the database too), and mails through Resend directly. An outage is one
 * mail and its end another. What it cannot see is Cloudflare itself being down: that is an outside
 * monitor's, which asks for the last thing known here (docs/LAUNCH_CHECKLIST.md).
 */

/** Two missed answers in a row: one alone may be a restart after a deploy. */
const TELL_AFTER = 2;
const ANSWER_WITHIN_MS = 60_000;
const MINUTE_MS = 60_000;

export type WatchState = {
  missed: number;
  downSince: number;
  told: boolean;
  /** ق-574: when it last looked, and what was wrong then. */
  lookedAt?: number;
  wrong?: string | null;
};
export type Mail = (subject: string, text: string) => Promise<void>;
type Memory = {
  read: () => Promise<WatchState | undefined>;
  write: (state: WatchState) => Promise<unknown>;
};
type Watch = {
  /** Null when the platform is ready, else what was wrong, in words. */
  look: () => Promise<string | null>;
  memory: Memory;
  /** Null while no address is set to be told: the look is kept all the same. */
  mail: Mail | null;
  now: number;
};

/** Asks the platform whether it is ready, and does not wait for ever. */
export function readiness(
  ask: (signal: AbortSignal) => Promise<Response>,
  within = ANSWER_WITHIN_MS
) {
  return async (): Promise<string | null> => {
    const signal = AbortSignal.timeout(within);
    const late = new Promise<never>((_, fail) =>
      signal.addEventListener("abort", () => fail(signal.reason))
    );
    try {
      const response = await Promise.race([ask(signal), late]);
      await response.body?.cancel();
      return response.ok ? null : `أجابت المنصة بالرمز ${response.status}.`;
    } catch {
      return "لم تجب المنصة.";
    }
  };
}

export function resendMail(
  settings: { key: string; from: string; to: string },
  endpoint = "https://api.resend.com"
): Mail {
  return async (subject, text) => {
    const response = await fetch(`${endpoint}/emails`, {
      method: "POST",
      headers: { authorization: `Bearer ${settings.key}`, "content-type": "application/json" },
      body: JSON.stringify({ from: settings.from, to: [settings.to], subject, text }),
    });
    if (!response.ok) throw new Error(`watch: the mail was refused (${response.status})`);
  };
}

const downText = (wrong: string, minutes: number) =>
  `سألنا منصة كودك مرتين متتاليتين ولم تكن جاهزة، منذ ${minutes} دقيقة تقريباً. ${wrong}` +
  "\n\nالمتاجر ولوحات التجار لا تعمل الآن على الأغلب. أخبر مبرمج المنصة، ومن عنده لوحة Cloudflare" +
  " يجد السبب في سجلها." +
  "\n\nهذه رسالة من مراقب يعمل خارج المنصة. ستصلك رسالة أخرى حين تعود المنصة.";

/**
 * One look, kept whatever becomes of it. A mail that did not leave throws before the state is
 * written as told, so the next look sends it again.
 */
export async function watchPlatform({ look, memory, mail, now }: Watch): Promise<void> {
  const wrong = await look();
  const before = (await memory.read()) ?? { missed: 0, downSince: now, told: false };
  const minutes = Math.round((now - before.downSince) / MINUTE_MS);
  const looked = { lookedAt: now, wrong };
  if (wrong === null) {
    const well = { missed: 0, downSince: now, told: false, ...looked };
    // Told of the outage, and not yet of its end: the end waits for its mail.
    await memory.write(before.told ? { ...before, ...looked } : well);
    if (!before.told) return;
    await mail?.(
      "عادت المنصة إلى العمل",
      `عادت منصة كودك إلى العمل، بعد توقف دام ${minutes} دقيقة تقريباً.`
    );
    await memory.write(well);
    return;
  }
  const state = { ...before, ...looked, missed: before.missed + 1 };
  if (before.missed === 0) state.downSince = now;
  await memory.write(state);
  if (!mail || state.told || state.missed < TELL_AFTER) return;
  await mail("تنبيه من كودك: المنصة متوقفة", downText(wrong, minutes));
  await memory.write({ ...state, told: true });
}
