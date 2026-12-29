/**
 * ق-577 — how much one process may say of its faults. The free plan has 5,000 reports a month, and
 * a database that is away fails every request: the same fault is said once in ten minutes, and
 * twenty are said in an hour. What was kept back is counted, and said with the next one.
 *
 * What a visitor's browser says of its own crash comes from outside, so it has a small part of the
 * hour to itself and cannot use up the server's.
 */
const MINUTE_MS = 60_000;
const SAME_MS = 10 * MINUTE_MS;
const HOUR_MS = 60 * MINUTE_MS;
const PER_HOUR = 20;
const FROM_PAGES = 5;
/** Faults remembered; the oldest is forgotten first. */
const MOST = 200;

type Seen = { saidAt: number; keptBack: number };

export function createReportLimit() {
  const faults = new Map<string, Seen>();
  let said: { at: number; fromPage: boolean }[] = [];

  const mayBeSaid = (seen: Seen | undefined, fromPage: boolean, now: number) => {
    said = said.filter(({ at }) => now - at < HOUR_MS);
    if (seen && now - seen.saidAt < SAME_MS) return false;
    if (said.length >= PER_HOUR) return false;
    return !fromPage || said.filter((one) => one.fromPage).length < FROM_PAGES;
  };

  /** How many times it happened unsaid since the last time; null when this one is kept back too. */
  return (fault: string, fromPage = false, now = Date.now()): number | null => {
    const seen = faults.get(fault);
    const keptBack = seen?.keptBack ?? 0;
    const say = mayBeSaid(seen, fromPage, now);
    faults.delete(fault);
    faults.set(
      fault,
      say ? { saidAt: now, keptBack: 0 } : { saidAt: seen?.saidAt ?? 0, keptBack: keptBack + 1 }
    );
    const oldest = faults.keys().next();
    if (faults.size > MOST && !oldest.done) faults.delete(oldest.value);
    if (!say) return null;
    said.push({ at: now, fromPage });
    return keptBack;
  };
}
