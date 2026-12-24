/**
 * ق-484 — where a conversation is read from: its last message. It opens there and follows what
 * comes, unless the person has gone up to read; then he is told that something new is below.
 */
import { useCallback, useLayoutEffect, useRef, useState } from "react";

/** Close enough to the end to count as reading it. */
const NEAR_PX = 48;
type Seen = { first?: string; last?: string; height: number };

export function useThreadEnd(messages: { id: string; mine: boolean }[]) {
  const box = useRef<HTMLDivElement>(null);
  const reading = useRef(true); // the end is on the screen
  const seen = useRef<Seen>({ height: 0 });
  const [below, setBelow] = useState(false);
  const toEnd = useCallback(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
    reading.current = true;
    setBelow(false);
  }, []);
  const onScroll = () => {
    const at = box.current;
    if (!at) return;
    reading.current = at.scrollHeight - at.scrollTop - at.clientHeight < NEAR_PX;
    if (reading.current) setBelow(false);
  };
  const first = messages[0]?.id;
  const last = messages.at(-1);
  const mine = last?.mine;
  useLayoutEffect(() => {
    const at = box.current;
    if (!at) return;
    const was = seen.current;
    if (was.last !== last?.id) {
      if (reading.current || mine) toEnd();
      else setBelow(true);
    } else if (was.first !== first) {
      at.scrollTop += at.scrollHeight - was.height; // older ones came above: he stays where he was
    }
    seen.current = { first, last: last?.id, height: at.scrollHeight };
  }, [first, last?.id, mine, toEnd]);
  return { box, onScroll, below, toEnd };
}
