/** ق-498 — a search box's words once the typing pauses: the server isn't asked per letter. */
import { useEffect, useState } from "react";

const PAUSE_MS = 300;

export function usePausedWords(typed: string) {
  const words = typed.trim();
  const [paused, setPaused] = useState(words);
  useEffect(() => {
    const timer = setTimeout(() => setPaused(words), PAUSE_MS);
    return () => clearTimeout(timer);
  }, [words]);
  return paused;
}
