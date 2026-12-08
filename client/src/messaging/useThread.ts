/**
 * The state of one open conversation: its first page, older pages on request, and new messages
 * asked for every fifteen seconds while the page is in view (spec §٥).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { Conversation, Message, ThreadApi, ThreadPayload } from "./types";

const POLL_MS = 15_000;
export const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "تعذّر الاتّصال. حاول مرّة أخرى.";

/** What arrived after the last message this screen holds — skipped while the page is hidden. */
function pollNewer(api: ThreadApi, lastId: string | null, onPage: (page: ThreadPayload) => void) {
  if (document.hidden || !lastId) return;
  void api
    .load(`?after=${encodeURIComponent(lastId)}`)
    .then(onPage)
    .catch(() => undefined);
}

export function useThread(api: ThreadApi) {
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [olderCursor, setOlderCursor] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const last = useRef<string | null>(null);
  const merge = useCallback((incoming: Message[]) => {
    if (!incoming.length) return;
    setMessages((current) => {
      const seen = new Set(current.map((message) => message.id));
      return [...current, ...incoming.filter((message) => !seen.has(message.id))];
    });
    last.current = incoming.at(-1)!.id;
  }, []);
  useEffect(() => {
    let live = true;
    api
      .load("")
      .then((page) => {
        if (!live) return;
        setConversation(page.conversation);
        setMessages(page.messages);
        setOlderCursor(page.nextCursor);
        last.current = page.messages.at(-1)?.id ?? null;
      })
      .catch((error) => live && setFailure(errorText(error)));
    const timer = window.setInterval(
      () =>
        pollNewer(api, last.current, (page) => {
          setConversation(page.conversation);
          merge(page.messages);
        }),
      POLL_MS
    );
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, [api, merge]);
  const loadOlder = useCallback(async () => {
    if (!olderCursor) return;
    const page = await api.load(`?cursor=${encodeURIComponent(olderCursor)}`);
    setMessages((current) => [...page.messages, ...current]);
    setOlderCursor(page.nextCursor);
  }, [api, olderCursor]);
  const lastId = useCallback(() => last.current, []);
  return {
    conversation,
    setConversation,
    lastId,
    messages,
    setMessages,
    merge,
    olderCursor,
    loadOlder,
    failure,
    setFailure,
  };
}
