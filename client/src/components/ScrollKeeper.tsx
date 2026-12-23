/**
 * G-09 — where a page opens: at its top when it is new, and where the person left it when they
 * come back to it (the Back button, or a reload). One component in App, for every surface.
 *
 * The page they return to is usually still loading, so the place waits for the page to grow tall
 * enough, three seconds at most, and gives way the moment they scroll by hand.
 */
import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation } from "wouter";

const STORED = "codiq:scroll";
const WAIT_MS = 3_000;
const BY_HAND = ["wheel", "touchstart", "keydown", "pointerdown"] as const;

const here = () => window.location.pathname + window.location.search;

/**
 * The address Back or Forward led to. Heard here, when the file loads: a window's listeners run
 * in the order they were added, and the router's draws the page before a later one is called.
 */
let cameBackTo: string | null = null;
window.addEventListener("popstate", () => {
  cameBackTo = here();
});

function stored(): Map<string, number> {
  try {
    return new Map(JSON.parse(sessionStorage.getItem(STORED) ?? "[]") as [string, number][]);
  } catch {
    return new Map();
  }
}
function store(places: Map<string, number>) {
  try {
    sessionStorage.setItem(STORED, JSON.stringify(Array.from(places).slice(-50)));
  } catch {
    // no storage: a reload opens at the top
  }
}

/** Scrolls to `top` once the page is tall enough; `done` runs when it stops trying. */
function returnTo(top: number, done: () => void) {
  const until = Date.now() + WAIT_MS;
  let frame = 0;
  const stop = () => {
    cancelAnimationFrame(frame);
    BY_HAND.forEach((name) => window.removeEventListener(name, stop));
    done();
  };
  const attempt = () => {
    const room = document.documentElement.scrollHeight - window.innerHeight;
    if (room >= top || Date.now() > until) {
      window.scrollTo(0, top);
      stop();
    } else frame = requestAnimationFrame(attempt);
  };
  BY_HAND.forEach((name) => window.addEventListener(name, stop, { passive: true }));
  attempt();
  return stop;
}

function reloaded() {
  const [entry] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
  return entry?.type === "reload" || entry?.type === "back_forward";
}

export function ScrollKeeper() {
  const [path] = useLocation();
  const places = useRef(stored());
  /** The place to return to, until it is reached. */
  const returning = useRef<number | null>(null);
  const opened = useRef(false);

  useEffect(() => {
    window.history.scrollRestoration = "manual";
    const note = () => {
      if (returning.current === null) places.current.set(here(), window.scrollY);
    };
    const leave = () => store(places.current);
    window.addEventListener("scroll", note, { passive: true });
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("scroll", note);
      window.removeEventListener("pagehide", leave);
    };
  }, []);

  useLayoutEffect(() => {
    const first = !opened.current;
    opened.current = true;
    const back = first ? reloaded() : cameBackTo === here();
    cameBackTo = null;
    if (!back) {
      if (!first && !window.location.hash) window.scrollTo(0, 0);
      return undefined;
    }
    returning.current = places.current.get(here()) ?? 0;
    return returnTo(returning.current, () => {
      returning.current = null;
    });
  }, [path]);

  return null;
}
