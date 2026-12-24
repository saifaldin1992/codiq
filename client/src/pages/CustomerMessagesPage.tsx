/**
 * Messaging, channel 1 on the storefront: the store's own customer and his store, in one
 * conversation (spec §٢). The store's assistant answers first, as in the market; his session is
 * this store's only, so this page can reach no other store's messages.
 *
 * ق-484: visiting the page reads the conversation he has; the first one begins when he asks.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { MessagesSquare } from "lucide-react";
import { useStorefront } from "@/components/StorefrontProvider";
import { EmptyState, ErrorState, LoadingState } from "@/components/StorefrontStates";
import { SignInFirst } from "@/components/storefront/sign-in-first";
import { arMessaging as words } from "@/i18n/ar-messaging";
import { MessageThread } from "@/messaging/MessageThread";
import { jsonCall, threadCalls } from "@/messaging/http";
import type { InboxPayload, ThreadPayload } from "@/messaging/types";
import { errorText } from "@/messaging/useThread";

/** His one conversation with this store: its id, null when he has none, undefined while asked. */
function useMine(slug: string, signedIn: boolean) {
  const [id, setId] = useState<string | null | undefined>(undefined);
  const [failure, setFailure] = useState<string | null>(null);
  const base = `/api/store/${encodeURIComponent(slug)}/account/messages`;
  const settle = useCallback(async (work: Promise<string | null>) => {
    setFailure(null);
    await work.then(setId, (error) => setFailure(errorText(error)));
  }, []);
  const find = useCallback(
    () =>
      settle(
        jsonCall<InboxPayload>(`${base}?limit=1`).then((page) => page.conversations[0]?.id ?? null)
      ),
    [base, settle]
  );
  const begin = () =>
    settle(
      jsonCall<ThreadPayload>(base, { method: "POST", body: "{}" }).then(
        (page) => page.conversation.id
      )
    );
  useEffect(() => {
    if (signedIn) void find();
  }, [signedIn, find]);
  return { id, failure, retry: id === null ? begin : find, begin };
}

export default function CustomerMessagesPage() {
  const { slug, customer, loading } = useStorefront();
  const signedIn = Boolean(customer && !customer.isGuest);
  const mine = useMine(slug, signedIn);
  const { id } = mine;
  const api = useMemo(
    () => (id ? threadCalls({ side: "storefront", storeSlug: slug, id }) : null),
    [slug, id]
  );
  if (loading) return <LoadingState />;
  if (!signedIn) return <SignInFirst storeSlug={slug} title={words.title} why={words.signInWhy} />;
  if (mine.failure) return <ErrorState message={mine.failure} retry={() => void mine.retry()} />;
  if (id === undefined) return <LoadingState label={words.opening} />;
  return (
    <section className="mx-auto max-w-[720px] space-y-4" data-testid="storefront-messages">
      <h1 className="flex items-center gap-2 text-2xl font-black text-[var(--storefront-text)]">
        <MessagesSquare className="h-6 w-6" /> {words.title}
      </h1>
      {api ? (
        <MessageThread api={api} side="customer" />
      ) : (
        <EmptyState
          title={words.empty}
          detail={words.startAbout}
          action={{ label: words.start, onClick: () => void mine.begin() }}
        />
      )}
    </section>
  );
}
