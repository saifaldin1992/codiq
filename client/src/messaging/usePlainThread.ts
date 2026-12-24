/**
 * One plain thread on a dashboard (ر-ب): read it from `url`, post `{ body }` to the same `url` and
 * read it again. ق-484: it asks for what is new every fifteen seconds while the page is seen —
 * unless `watch` is false, for a thread whose every reading is written in a log.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { dashboardApi as call } from "@/lib/dashboard-api";
import { useWhileSeen } from "@/lib/while-seen";
import { inOrder, wroteSince } from "./in-order";
import type { PlainMessage } from "./PlainThread";

const POLL_MS = 15_000;
type Paged<M> = { messages: M[]; nextCursor: string | null };

export function usePlainThread<Page extends Paged<PlainMessage>>(url: string, watch = true) {
  type Said = Page["messages"][number];
  const [page, setPage] = useState<Page | null>(null);
  const [messages, setMessages] = useState<Said[]>([]);
  const [older, setOlder] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const held = useRef<Said[]>([]);
  const opened = useRef(false);
  const fail = (error: Error) => setFailure(error.message);
  const show = useCallback((next: Said[]) => {
    held.current = next;
    setMessages(next);
  }, []);
  const read = useCallback(
    async (background = false) => {
      const now = await call<Page>(url, { background });
      if (!held.current.length) setOlder(now.nextCursor);
      if (!opened.current) setFailure(null); // the first reading came at last
      opened.current = true;
      show(inOrder(held.current, now.messages));
      setPage(now);
    },
    [url, show]
  );
  const load = useCallback(
    () =>
      read().then(
        () => setFailure(null),
        (error: Error) => setFailure(error.message)
      ),
    [read]
  );
  useEffect(() => {
    opened.current = false;
    setPage(null);
    show([]);
    void load();
  }, [load, show]);
  useWhileSeen(POLL_MS, () => (watch || !page ? read(true) : Promise.resolve()));
  const send = async (body: string) => {
    const last = held.current.at(-1)?.id ?? null;
    let refused: Error | null = null;
    await call(url, { method: "POST", body: JSON.stringify({ body }) }).catch((error: Error) => {
      refused = error;
    });
    await load();
    // An answer that was lost may have been a message that was written: it was just looked for.
    if (!refused || wroteSince(held.current, last, body)) return true;
    fail(refused);
    return false;
  };
  const loadOlder = () =>
    call<Page>(`${url}?cursor=${encodeURIComponent(older ?? "")}`).then((more) => {
      show(inOrder(held.current, more.messages));
      setOlder(more.nextCursor);
      setFailure(null);
    }, fail);
  return { page, messages, failure, load, send, fail, loadOlder: older ? loadOlder : null };
}
