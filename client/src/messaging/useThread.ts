/**
 * The state of one open conversation: its first page, older pages on request, and new messages
 * asked for every fifteen seconds while the page is in view (spec §٥). ق-484: a first page that
 * did not arrive is asked for again the same way, and on request.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useWhileSeen } from "@/lib/while-seen";
import { inOrder } from "./in-order";
import type { Conversation, Message, ThreadApi } from "./types";

const POLL_MS = 15_000;
export const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "تعذّر الاتّصال. حاول مرّة أخرى.";

/** What the screen holds: the conversation, and its messages in their order. */
function useHeld() {
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const held = useRef<Message[]>([]);
  const show = useCallback((next: Message[]) => {
    held.current = next;
    setMessages(next);
  }, []);
  const merge = useCallback((incoming: Message[]) => show(inOrder(held.current, incoming)), [show]);
  /** What an answer says of the conversation; what it leaves out stays as it was. */
  const moved = useCallback(
    (now: Conversation) => setConversation((was) => (was ? { ...was, ...now } : now)),
    []
  );
  const lastId = useCallback(() => held.current.at(-1)?.id ?? null, []);
  return { conversation, setConversation, messages, held, show, merge, moved, lastId };
}

export function useThread(calls: ThreadApi) {
  const { setConversation, show, ...state } = useHeld();
  const { lastId, merge, moved } = state;
  const [olderCursor, setOlderCursor] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const open = useRef(calls); // the conversation on the screen: another's late answer is dropped

  const first = useCallback(async () => {
    try {
      const page = await calls.load("");
      if (open.current !== calls) return;
      setConversation(page.conversation);
      show(page.messages);
      setOlderCursor(page.nextCursor);
      setFailure(null);
    } catch (error) {
      if (open.current === calls) setFailure(errorText(error));
    }
  }, [calls, show, setConversation]);
  /** What came after the last message this screen holds. */
  const catchUp = useCallback(async () => {
    const last = lastId();
    if (!last) return first();
    const page = await calls.load(`?after=${encodeURIComponent(last)}`);
    if (open.current !== calls) return;
    moved(page.conversation);
    if (page.messages.length) merge(page.messages);
  }, [calls, first, lastId, merge, moved]);
  useEffect(() => {
    open.current = calls;
    setConversation(null);
    setFailure(null);
    show([]);
    void first();
  }, [calls, first, show, setConversation]);
  useWhileSeen(POLL_MS, catchUp);

  const loadOlder = useCallback(async () => {
    try {
      const page = await calls.load(`?cursor=${encodeURIComponent(olderCursor ?? "")}`);
      if (open.current !== calls) return;
      merge(page.messages);
      setOlderCursor(page.nextCursor);
      setFailure(null);
    } catch (error) {
      setFailure(errorText(error));
    }
  }, [calls, olderCursor, merge]);
  return {
    ...state,
    first,
    catchUp,
    loadOlder: olderCursor ? loadOlder : null,
    failure,
    setFailure,
  };
}
