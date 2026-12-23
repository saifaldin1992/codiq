/**
 * G-01 — a page whose code arrives when it is opened, and what happens when it does not arrive.
 *
 * Every deploy removes the previous build's files, so a tab opened before it asks for a file that
 * is gone: the server answers, the file does not, and one reload brings the new build (ق-223). On
 * a phone the same request also fails because the connection dropped: a reload would then trade the
 * page for the browser's own error, so none is made. Either way, a page that still does not arrive
 * says so in Arabic, in its own place, with a button that asks for it again.
 *
 * The mark that a reload was tried is cleared only by a page that arrived, so a file gone for good
 * cannot loop the tab.
 */
import {
  type ComponentProps,
  type ComponentType,
  lazy,
  type LazyExoticComponent,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { counted } from "./connection";
import { exchange } from "./net";

const MARK = "codiq:preload-reload";

/** True when a reload was already tried, or when this browser gives no place to note it. */
function reloadTried(): boolean {
  try {
    return sessionStorage.getItem(MARK) === "1";
  } catch {
    return true;
  }
}
function note(tried: boolean) {
  try {
    if (tried) sessionStorage.setItem(MARK, "1");
    else sessionStorage.removeItem(MARK);
  } catch {
    // no storage: `reloadTried` already says so
  }
}

const serverAnswers = () =>
  exchange("/index.html", { cache: "no-store", background: true }).then(
    (answer) => answer.ok,
    () => false
  );

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- React's own bound for `lazy`
type Page = ComponentType<any>;
type Load<T extends Page> = () => Promise<{ default: T }>;

/**
 * The parts of the open page whose code did not arrive, as they are drawn. A screen of four cards
 * says it once, in the first one's place, and one press asks for all four again.
 */
let missing: Array<() => Promise<void>> = [];
const watchers = new Set<() => void>();
function nowMissing(parts: typeof missing) {
  missing = parts;
  watchers.forEach((tell) => tell());
}
const watch = (tell: () => void) => {
  watchers.add(tell);
  return () => void watchers.delete(tell);
};

function NotArrived<T extends Page>({ load, page }: { load: Load<T>; page: ComponentProps<T> }) {
  const [Arrived, setArrived] = useState<{ page: T } | null>(null);
  const [busy, setBusy] = useState(false);
  const [again] = useState(() => async () => {
    try {
      const module = await load();
      note(false);
      setArrived({ page: module.default });
    } catch {
      if (await serverAnswers()) window.location.reload();
    }
  });
  const speaks = useSyncExternalStore(watch, () => missing[0] === again);
  useEffect(() => {
    if (Arrived) return undefined;
    nowMissing([...missing, again]);
    return () => nowMissing(missing.filter((part) => part !== again));
  }, [Arrived, again]);

  if (Arrived) return <Arrived.page {...page} />;
  if (!speaks) return null;
  const askAll = async () => {
    setBusy(true);
    await Promise.all(missing.map((ask) => ask()));
    setBusy(false);
  };
  return (
    <div
      role="alert"
      data-testid="page-not-arrived"
      className="mx-auto flex max-w-md flex-col items-center gap-3 p-8 text-center"
    >
      <h2 className="text-lg font-bold text-codiq-text">{t("net.pageTitle")}</h2>
      <p className="text-sm text-codiq-text-muted">{t("net.pageBody")}</p>
      <Button size="sm" disabled={busy} onClick={() => void askAll()}>
        <RotateCcw size={16} aria-hidden />
        {t("net.retry")}
      </Button>
    </div>
  );
}

/**
 * `load`, and one reload of the tab when the file is gone from a server that answers. Rejects when
 * it cannot arrive at all.
 */
export async function arrive<T>(load: () => Promise<T>): Promise<T> {
  try {
    const module = await counted(load());
    note(false);
    return module;
  } catch (error) {
    if (reloadTried() || !(await serverAnswers())) throw error;
    note(true);
    window.location.reload();
    return new Promise<never>(() => undefined); // the tab is leaving
  }
}

export function lazyPage<T extends Page>(load: Load<T>): LazyExoticComponent<T> {
  const page = lazy<Page>(() =>
    arrive(load).catch(() => ({
      default: (props: ComponentProps<T>) => <NotArrived load={load} page={props} />,
    }))
  );
  return page as LazyExoticComponent<T>; // what stands in for it takes the same props
}

/**
 * G-20 — one named screen of a module, whose code is asked for when the screen is first opened: a
 * shell carries its menu and its first screen, not every screen behind the menu. The shells'
 * `PageBoundary` holds the place while it comes.
 */
export const lazyScreen = <M, K extends keyof M>(load: () => Promise<M>, name: K) =>
  lazyPage(() => load().then((module) => ({ default: module[name] as Extract<M[K], Page> })));
