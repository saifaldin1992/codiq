/**
 * Messaging slice ر-أ — «رسائلي» for the shopper: one conversation per store, the store's
 * assistant answering first (ق-262). The list, one conversation, and the «راسل المتجر» button.
 */
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { LifeBuoy, LoaderCircle, MessagesSquare } from "lucide-react";
import { accountCall, useShopper } from "../market-shopper";
import { useMarketList } from "../use-market-list";
import { MarketEmptyState } from "../MarketEmptyState";
import { MoreButton } from "../components/MoreButton";
import { MarketSignIn } from "./MarketAccountPages";
import { MessageThread, Failure } from "../../messaging/MessageThread";
import { threadCalls } from "../../messaging/http";
import {
  STATUS_LABELS,
  type Conversation,
  type InboxPayload,
  type ThreadApi,
  type ThreadPayload,
} from "../../messaging/types";

const secondary =
  "flex w-full items-center justify-center gap-2 rounded-full border border-[var(--codiq-border)] bg-[var(--codiq-surface)] py-2.5 text-sm font-bold text-[var(--codiq-text)]";

/**
 * The support tickets, in the same inbox (spec §٤: shown beside the conversations, not migrated) —
 * as Samsung's app keeps «the feedback you sent» where its answers arrive.
 */
function TicketsRow() {
  const [summary, setSummary] = useState<{ open: number; awaitingYou: number } | null>(null);
  useEffect(() => {
    void accountCall<{ summary: { open: number; awaitingYou: number } }>(
      "/api/market/tickets?tab=open&limit=1"
    )
      .then((body) => setSummary(body.summary))
      .catch(() => undefined);
  }, []);
  if (!summary?.open) return null;
  return (
    <Link
      href="/tickets"
      className="flex items-center justify-between gap-2 rounded-[22px] bg-[var(--codiq-surface)] p-4 shadow-sm"
      data-testid="market-messages-tickets"
    >
      <span className="flex items-center gap-2 text-sm font-black text-[var(--codiq-text)]">
        <LifeBuoy className="h-4 w-4" /> تذاكر الدعم المفتوحة:{" "}
        {summary.open.toLocaleString("ar-IQ")}
      </span>
      {summary.awaitingYou ? (
        <span className="text-[11px] font-bold text-[var(--codiq-danger)]">
          بانتظار ردّك: {summary.awaitingYou.toLocaleString("ar-IQ")}
        </span>
      ) : null}
    </Link>
  );
}

function ConversationRow({ conversation }: { conversation: Conversation }) {
  return (
    <li>
      <Link
        href={`/messages/${conversation.id}`}
        className="block space-y-1 rounded-[22px] bg-[var(--codiq-surface)] p-4 shadow-sm"
        data-testid={`market-conversation-${conversation.store.slug}`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-black text-[var(--codiq-text)]">
            {conversation.store.name}
          </span>
          <span className="text-[11px] text-[var(--codiq-text-muted)]">
            {STATUS_LABELS[conversation.status]}
          </span>
        </div>
        <p className="truncate text-xs text-[var(--codiq-text-secondary)]">
          {conversation.lastMessage?.deleted ? "حُذفت هذه الرسالة" : conversation.lastMessage?.body}
        </p>
        {conversation.unread ? (
          <p
            className="text-[11px] font-bold text-[var(--codiq-danger)]"
            data-testid="market-conversation-unread"
          >
            رسالة جديدة
          </p>
        ) : null}
      </Link>
    </li>
  );
}

export function MarketMessagesPage() {
  const { status, shopper } = useShopper();
  const list = useMarketList<Conversation>(
    shopper ? "/api/market/messages" : null,
    "conversations"
  );
  if (status === "loading") return null;
  if (!shopper) return <MarketSignIn />;
  return (
    <div className="space-y-4" data-testid="market-messages">
      <h1 className="text-xl font-black text-[var(--codiq-text)]">رسائلي</h1>
      <TicketsRow />
      {!list.items ? (
        <LoaderCircle className="mx-auto h-5 w-5 animate-spin text-[var(--codiq-text-muted)]" />
      ) : null}
      {list.items?.length === 0 ? (
        <MarketEmptyState
          icon={MessagesSquare}
          title="لا رسائل بعد"
          body="راسل أيّ متجر من صفحته أو من صفحة طلبك، ويجيبك مساعده فوراً."
        />
      ) : null}
      <ul className="space-y-3">
        {list.items?.map((conversation) => (
          <ConversationRow key={conversation.id} conversation={conversation} />
        ))}
      </ul>
      <MoreButton list={list} className={secondary} />
    </div>
  );
}

export function MarketConversationPage() {
  const { id = "" } = useParams<{ id: string }>();
  const { status, shopper } = useShopper();
  const [title, setTitle] = useState<string | null>(null);
  const api = useMemo<ThreadApi>(() => {
    const calls = threadCalls({ side: "market", id }, accountCall);
    return {
      ...calls,
      load: async (query) => {
        const page = await calls.load(query);
        setTitle(page.conversation.store.name);
        return page;
      },
    };
  }, [id]);
  if (status === "loading") return null;
  if (!shopper) return <MarketSignIn />;
  return (
    <div className="space-y-4" data-testid="market-conversation">
      <Link href="/messages" className="text-xs font-bold text-[var(--codiq-accent)]">
        ← رسائلي
      </Link>
      <h1 className="text-lg font-black text-[var(--codiq-text)]">{title ?? "المحادثة"}</h1>
      <MessageThread api={api} side="shopper" />
    </div>
  );
}

/** «راسل المتجر»: opens the one conversation with this store (or the existing one). */
export function MessageStoreButton({
  storeSlug,
  orderId,
  compact = false,
}: {
  storeSlug: string;
  orderId?: string;
  compact?: boolean;
}) {
  const { shopper } = useShopper();
  const [, navigate] = useLocation();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const open = () => {
    if (!shopper) return navigate("/account");
    setBusy(true);
    void accountCall<ThreadPayload>("/api/market/messages", {
      method: "POST",
      body: JSON.stringify({ storeSlug, ...(orderId ? { orderId } : {}) }),
    })
      .then((page) => navigate(`/messages/${page.conversation.id}`))
      .catch((error: Error) => setFailure(error.message))
      .finally(() => setBusy(false));
  };
  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={open}
        className={
          compact
            ? "inline-flex items-center gap-1 rounded-full bg-[var(--codiq-surface-sunken)] px-3 py-1.5 text-xs font-bold text-[var(--codiq-text)]"
            : secondary
        }
        data-testid="market-message-store"
      >
        <MessagesSquare className="h-4 w-4" /> راسل المتجر
      </button>
      {compact ? null : <Failure text={failure} />}
    </>
  );
}

/** The header's envelope: unread conversations at a glance. */
export function MessagesLink() {
  const [unread, setUnread] = useState(0);
  const [location] = useLocation();
  useEffect(() => {
    void accountCall<InboxPayload>("/api/market/messages?limit=1")
      .then((page) => setUnread(page.unreadCount))
      .catch(() => undefined);
  }, [location]);
  return (
    <Link
      href="/messages"
      aria-label={unread ? `الرسائل، ${unread} غير مقروءة` : "الرسائل"}
      className="relative rounded-full p-1.5 text-[var(--codiq-text-secondary)]"
      data-testid="market-messages-link"
    >
      <MessagesSquare className="h-5 w-5" />
      {unread ? (
        <span
          className="absolute -left-1 -top-0.5 min-w-4 rounded-full bg-[var(--codiq-danger)] px-1 text-center text-[9px] font-black leading-4 text-[var(--codiq-surface)]"
          data-testid="market-messages-badge"
        >
          {unread > 99 ? "99+" : unread.toLocaleString("ar-IQ")}
        </span>
      ) : null}
    </Link>
  );
}
