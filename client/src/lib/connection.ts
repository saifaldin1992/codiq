/**
 * G-03 — what the page knows about its connection.
 *
 * The bar: a read that got no answer leaves the page without its data, so one bar over every page
 * says so and offers to try again. It leaves when every such read has been answered since, when
 * the person closes it, or on another page. `useRetries()` is the page's key: a new number mounts
 * the page afresh and its reads run again.
 *
 * The wait: «جارٍ التحميل» is true only while something is on its way. `useNothingComing()` tells
 * a loading line that nothing is any more, whatever ended it, so none turns for ever.
 */
import { useEffect, useState, useSyncExternalStore } from "react";

/** Longer than the moment between two reads that follow each other. */
const PAUSE_MS = 1_000;

const unanswered = new Map<string, string>();
let lost: string | null = null;
let retries = 0;
let onTheirWay = 0;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
const changed = () => listeners.forEach((listener) => listener());

function show(words: string | null) {
  if (lost === words) return;
  lost = words;
  changed();
}

/** A read of the page on screen got no answer; `words` say why. */
export function readUnanswered(url: string, words: string) {
  unanswered.set(url, words);
  show(words);
}
export function readAnswered(url: string) {
  if (unanswered.delete(url)) show(Array.from(unanswered.values()).pop() ?? null);
}

/** The person closed the bar, or moved to another page. */
export function forgetUnanswered() {
  unanswered.clear();
  show(null);
}

export function retryPage() {
  unanswered.clear();
  lost = null;
  retries += 1;
  changed();
}

/** Counts `work` as on its way until it settles. */
export async function counted<T>(work: Promise<T>): Promise<T> {
  onTheirWay += 1;
  changed();
  try {
    return await work;
  } finally {
    onTheirWay -= 1;
    changed();
  }
}

export const useConnectionLoss = () =>
  useSyncExternalStore(
    subscribe,
    () => lost,
    () => null
  );
export const useRetries = () =>
  useSyncExternalStore(
    subscribe,
    () => retries,
    () => 0
  );

/** True once nothing has been on its way for a moment: what is awaited will not come. */
export function useNothingComing() {
  const busy = useSyncExternalStore(
    subscribe,
    () => onTheirWay > 0,
    () => true
  );
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    setPaused(false);
    if (busy) return undefined;
    const timer = setTimeout(() => setPaused(true), PAUSE_MS);
    return () => clearTimeout(timer);
  }, [busy]);
  return paused && !busy;
}
