/**
 * Messaging slice ر-أ — the store's inbox with its customers, for the merchant and for an employee
 * holding `messages.reply`. Each store's inbox is its own (ق-262): every URL here is the store's.
 */
import { useMemo, useState } from "react";
import { Link } from "wouter";
import { ArrowRight, MessagesSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Failure, MessageThread } from "@/messaging/MessageThread";
import type { SavedReply } from "@/messaging/Composer";
import { jsonCall as call, threadCalls } from "@/messaging/http";
import {
  STATUS_LABELS,
  type Conversation,
  type InboxPayload,
  type ServiceFigures,
  type ThreadApi,
} from "@/messaging/types";
import { useInbox } from "@/messaging/useInbox";
import { LoadMoreButton } from "./LoadMoreButton";
import { SavedRepliesManager, useSavedReplies } from "./StoreSavedReplies";
import { LOCALE } from "@/lib/locale";
import { useStorePage } from "@/lib/may";
import { NotRead } from "@/components/ui/not-read";
import { LoadingSkeleton } from "@/components/ui/skeleton";
import { TextAreaField } from "@/components/ui/field";
import { Card } from "@/components/ui/card";
const FILTERS = [
  { value: "waiting_store", label: "تنتظر ردّك" },
  { value: "", label: "الكلّ" },
  { value: "waiting_customer", label: "بانتظار الزبون" },
  { value: "open", label: "مع المساعد" },
  { value: "closed", label: "منتهية" },
];

const conversationsOf = (page: InboxPayload) => page.conversations;

function inboxUrl(storeSlug: string, filter: string) {
  const query = filter ? `?status=${filter}` : "";
  const url = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/messages${query}`;
  return url;
}

function storeThreadApi(storeSlug: string, id: string): ThreadApi {
  // The store answers in words only, and it is not the one who rates.
  const calls = threadCalls({ side: "store", storeSlug, id });
  const send: ThreadApi["send"] = ({ body, after }) => calls.send({ body, after });
  return { ...calls, send, rate: undefined };
}

/** What Samsung measures at its desk, measured here from the store's own conversations. */
function ServiceLine({ service }: { service: ServiceFigures | null }) {
  if (!service) return null;
  const { satisfaction } = service;
  const number = (value: number | null | undefined) => (value ?? 0).toLocaleString(LOCALE);
  const rated =
    `رضا الزبائن ${number(satisfaction.average)} من ٥، ` +
    `وحُلّت ${number(satisfaction.resolvedShare)}٪ ` +
    `(${number(satisfaction.ratings)} تقييم في ٩٠ يوماً)`;
  return (
    <p className="text-xs text-codiq-text-secondary" data-testid="store-service-figures">
      {service.typicalReply ? `تردّ عادةً ${service.typicalReply}` : "لا قياس لسرعة ردّك بعد"}
      {" · "}
      {satisfaction.ratings ? rated : "لا تقييمات بعد"}
    </p>
  );
}

function InboxRow({ item, onOpen }: { item: Conversation; onOpen: () => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="w-full space-y-1 rounded-2xl border border-codiq-border p-3 text-right"
        data-testid="store-conversation"
      >
        <span className="flex items-center justify-between gap-2 text-sm font-black">
          <span>
            {item.customer?.name ?? "زبون"}
            {item.customer?.channel === "storefront" ? (
              <span className="mr-1 text-[10px] font-semibold text-codiq-text-muted">
                (واجهة المتجر)
              </span>
            ) : null}
          </span>
          <span className="text-[11px] font-semibold text-codiq-text-muted">
            {STATUS_LABELS[item.status]}
          </span>
        </span>
        <span className="block truncate text-xs text-codiq-text-secondary">
          {item.lastMessage?.deleted ? "حُذفت هذه الرسالة" : item.lastMessage?.body}
        </span>
        {item.unread ? (
          <span
            className="text-[11px] font-bold text-codiq-danger"
            data-testid="store-conversation-unread"
          >
            رسالة جديدة
          </span>
        ) : null}
      </button>
    </li>
  );
}

type Inbox = ReturnType<typeof useInbox<Conversation, InboxPayload>>;

function InboxList({ inbox, onOpen }: { inbox: Inbox; onOpen: (id: string) => void }) {
  return (
    <>
      {inbox.failure ? <NotRead why={inbox.failure} onRetry={() => void inbox.load()} /> : null}
      {!inbox.rows && !inbox.failure ? <LoadingSkeleton /> : null}
      {inbox.rows?.length === 0 ? (
        <p className="text-sm text-codiq-text-muted">لا محادثات هنا.</p>
      ) : null}
      <ul className="space-y-2">
        {inbox.rows?.map((item) => (
          <InboxRow key={item.id} item={item} onOpen={() => onOpen(item.id)} />
        ))}
      </ul>
      <Failure text={inbox.moreFailure} />
      <LoadMoreButton
        cursor={inbox.nextCursor}
        busy={inbox.loadingMore}
        onLoad={() => void inbox.loadMore()}
      />
    </>
  );
}

function StoreThreadView({
  api,
  replies,
  onBack,
}: {
  api: ThreadApi;
  replies: SavedReply[];
  onBack: () => void;
}) {
  return (
    <Card className="max-w-[720px] space-y-3" data-testid="store-messages-thread">
      <Button variant="ghost" onClick={onBack} className="gap-1 px-0">
        <ArrowRight className="h-4 w-4" /> كلّ الرسائل
      </Button>
      <MessageThread api={api} side="store" savedReplies={replies} />
    </Card>
  );
}

export function StoreMessagesWorkspace({ storeSlug }: { storeSlug: string }) {
  const [filter, setFilter] = useState("waiting_store");
  const [openId, setOpenId] = useState<string | null>(() =>
    new URLSearchParams(window.location.search).get("c")
  );
  const inbox = useInbox({
    url: inboxUrl(storeSlug, filter),
    rowsOf: conversationsOf,
    paused: Boolean(openId),
  });
  const saved = useSavedReplies(storeSlug);
  const api = useMemo(
    () => (openId ? storeThreadApi(storeSlug, openId) : null),
    [storeSlug, openId]
  );
  if (api)
    return (
      <StoreThreadView
        api={api}
        replies={saved.replies}
        onBack={() => {
          // Back to a fresh list: the conversation just handled has moved on.
          setOpenId(null);
          void inbox.load();
        }}
      />
    );
  return (
    <Card className="max-w-[720px] space-y-3" data-testid="store-messages">
      <h2 className="flex items-center gap-2 text-lg font-black">
        <MessagesSquare className="h-5 w-5" /> رسائل الزبائن
      </h2>
      <ServiceLine service={inbox.page?.service ?? null} />
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((entry) => (
          <Button
            key={entry.value}
            size="sm"
            variant={filter === entry.value ? "default" : "outline"}
            onClick={() => setFilter(entry.value)}
          >
            {entry.label}
          </Button>
        ))}
      </div>
      <InboxList inbox={inbox} onOpen={setOpenId} />
      <SavedRepliesManager saved={saved} />
    </Card>
  );
}

/** On a market order: write to whoever placed it — opens, or continues, their conversation. */
export function MessageCustomerForm({
  storeSlug,
  orderId,
}: {
  storeSlug: string;
  orderId: string;
}) {
  const [text, setText] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const storePage = useStorePage(storeSlug);
  const send = () => {
    setBusy(true);
    void call<{ conversation: Conversation }>(
      `/api/merchant/stores/${encodeURIComponent(storeSlug)}/messages`,
      { method: "POST", body: JSON.stringify({ orderId, body: text.trim() }) }
    )
      .then((page) => {
        setSent(page.conversation.id);
        setText("");
        setFailure(null);
      })
      .catch((error: Error) => setFailure(error.message))
      .finally(() => setBusy(false));
  };
  return (
    <div className="space-y-2" data-testid="message-customer">
      <TextAreaField
        value={text}
        onChange={(event) => setText(event.target.value)}
        maxLength={2000}
        rows={2}
        aria-label="رسالة إلى الزبون"
        placeholder="اكتب رسالة إلى الزبون عن هذا الطلب…"
      />
      <Button size="sm" disabled={busy || !text.trim()} onClick={send}>
        أرسل إلى الزبون
      </Button>
      {sent ? (
        <Link
          className="block text-xs font-bold text-codiq-accent underline"
          data-testid="message-customer-open"
          href={`${storePage("orders/messages", "messages")}?c=${sent}`}
        >
          أُرسلت — افتح المحادثة من «رسائل الزبائن»
        </Link>
      ) : null}
      <Failure text={failure} />
    </div>
  );
}
