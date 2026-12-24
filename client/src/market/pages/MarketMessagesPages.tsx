/**
 * Messaging slice ر-أ — «رسائلي» for the shopper: one conversation per store, the store's
 * assistant answering first (ق-262). The list, one conversation, and the «راسل المتجر» button.
 */
import { useEffect, useMemo, useState } from "react";
import { LifeBuoy, MessagesSquare } from "lucide-react";
import { Link, useParams } from "wouter";
import { Card } from "@/components/ui/card";
import { NotRead } from "@/components/ui/not-read";
import { LoadingSkeleton } from "@/components/ui/skeleton";
import { LOCALE } from "@/lib/locale";
import { threadCalls } from "../../messaging/http";
import { MessageThread } from "../../messaging/MessageThread";
import {
  type Conversation,
  type InboxPayload,
  STATUS_LABELS,
  type ThreadApi,
} from "../../messaging/types";
import { useInbox } from "../../messaging/useInbox";
import { MoreButton } from "../components/MoreButton";
import { accountCall, useShopper } from "../market-shopper";
import { MarketEmptyState } from "../MarketEmptyState";
import { MarketSignIn } from "./MarketSignInPages";

const secondary =
  "flex w-full items-center justify-center gap-2 rounded-full border border-codiq-border bg-codiq-surface py-2.5 text-sm font-bold text-codiq-text";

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
    <Card
      as={Link}
      look="md"
      href="/tickets"
      className="flex items-center justify-between gap-2"
      data-testid="market-messages-tickets"
    >
      <span className="flex items-center gap-2 text-sm font-black text-codiq-text">
        <LifeBuoy className="h-4 w-4" /> تذاكر الدعم المفتوحة:{" "}
        {summary.open.toLocaleString(LOCALE)}
      </span>
      {summary.awaitingYou ? (
        <span className="text-[11px] font-bold text-codiq-danger">
          بانتظار ردّك: {summary.awaitingYou.toLocaleString(LOCALE)}
        </span>
      ) : null}
    </Card>
  );
}

function ConversationRow({ conversation }: { conversation: Conversation }) {
  return (
    <li>
      <Card
        as={Link}
        look="md"
        href={`/messages/${conversation.id}`}
        className="block space-y-1"
        data-testid={`market-conversation-${conversation.store.slug}`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-black text-codiq-text">
            {conversation.store.name}
          </span>
          <span className="text-[11px] text-codiq-text-muted">
            {STATUS_LABELS[conversation.status]}
          </span>
        </div>
        <p className="truncate text-xs text-codiq-text-secondary">
          {conversation.lastMessage?.deleted ? "حُذفت هذه الرسالة" : conversation.lastMessage?.body}
        </p>
        {conversation.unread ? (
          <p
            className="text-[11px] font-bold text-codiq-danger"
            data-testid="market-conversation-unread"
          >
            رسالة جديدة
          </p>
        ) : null}
      </Card>
    </li>
  );
}

const conversationsOf = (page: InboxPayload) => page.conversations;

export function MarketMessagesPage() {
  const { status, shopper } = useShopper();
  const url = shopper ? "/api/market/messages" : null;
  const list = useInbox({ url, rowsOf: conversationsOf, call: accountCall });
  if (status === "loading") return null;
  if (!shopper) return <MarketSignIn />;
  return (
    <div className="space-y-4" data-testid="market-messages">
      <h1 className="text-xl font-black text-codiq-text">رسائلي</h1>
      <TicketsRow />
      {list.failure ? <NotRead why={list.failure} onRetry={() => void list.load()} /> : null}
      {!list.rows && !list.failure ? <LoadingSkeleton /> : null}
      {list.rows?.length === 0 ? (
        <MarketEmptyState
          icon={MessagesSquare}
          title="لا رسائل بعد"
          body="راسل أيّ متجر من صفحته أو من صفحة طلبك، ويجيبك مساعده فوراً."
        />
      ) : null}
      <ul className="space-y-3">
        {list.rows?.map((conversation) => (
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
      <Link href="/messages" className="text-xs font-bold text-codiq-accent">
        ← رسائلي
      </Link>
      <h1 className="text-lg font-black text-codiq-text">{title ?? "المحادثة"}</h1>
      <MessageThread api={api} side="shopper" />
    </div>
  );
}
