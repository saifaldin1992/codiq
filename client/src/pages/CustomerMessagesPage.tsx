/**
 * Messaging, channel 1 on the storefront: the store's own customer and his store, in one
 * conversation (spec §٢). The store's assistant answers first, as in the market; his session is
 * this store's only, so this page can reach no other store's messages.
 */
import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { MessagesSquare } from "lucide-react";
import { useStorefront } from "@/components/StorefrontProvider";
import { EmptyState, ErrorState, LoadingState } from "@/components/StorefrontStates";
import { MessageThread } from "@/messaging/MessageThread";
import { jsonCall, threadCalls } from "@/messaging/http";
import type { ThreadPayload } from "@/messaging/types";

export default function CustomerMessagesPage() {
  const { slug, customer, loading } = useStorefront();
  const [, navigate] = useLocation();
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const base = `/api/store/${encodeURIComponent(slug)}/account/messages`;
  useEffect(() => {
    if (!customer || customer.isGuest) return;
    // Opens his one conversation with the store, or returns the one he has.
    void jsonCall<ThreadPayload>(base, { method: "POST", body: "{}" })
      .then((page) => setConversationId(page.conversation.id))
      .catch((error: Error) => setFailure(error.message));
  }, [base, customer]);
  const api = useMemo(
    () =>
      conversationId
        ? threadCalls({ side: "storefront", storeSlug: slug, id: conversationId })
        : null,
    [slug, conversationId]
  );
  if (loading) return <LoadingState />;
  if (!customer || customer.isGuest)
    return (
      <EmptyState
        title="سجّل الدخول لمراسلة المتجر"
        detail="تراسل المتجر من حسابك فيه، ويجيبك مساعده فوراً ثمّ أحد موظّفيه."
        action={{
          label: "تسجيل الدخول",
          onClick: () => {
            const back = encodeURIComponent(`/store/${slug}/account/messages`);
            navigate(`/store/${slug}/account/login?returnTo=${back}`);
          },
        }}
      />
    );
  if (failure) return <ErrorState message={failure} />;
  if (!api) return <LoadingState label="جارٍ فتح المحادثة…" />;
  return (
    <section className="mx-auto max-w-[720px] space-y-4" data-testid="storefront-messages">
      <h1 className="flex items-center gap-2 text-2xl font-black text-[var(--storefront-text)]">
        <MessagesSquare className="h-6 w-6" /> راسل المتجر
      </h1>
      <MessageThread api={api} side="customer" />
    </section>
  );
}
