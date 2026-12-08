/**
 * Messaging slice ر-أ — the store's inbox with its customers, for the merchant and for an employee
 * holding `messages.reply`. Each store's inbox is its own (ق-262): every URL here is the store's.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, LoaderCircle, MessagesSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MessageThread, Failure, type SavedReply } from "@/messaging/MessageThread";
import { jsonCall as call, threadCalls } from "@/messaging/http";
import {
  STATUS_LABELS,
  type Conversation,
  type InboxPayload,
  type ServiceFigures,
  type ThreadApi,
} from "@/messaging/types";
import { SavedRepliesManager, useSavedReplies } from "./StoreSavedReplies";
const FILTERS = [
  { value: "waiting_store", label: "تنتظر ردّك" },
  { value: "", label: "الكلّ" },
  { value: "waiting_customer", label: "بانتظار الزبون" },
  { value: "open", label: "مع المساعد" },
  { value: "closed", label: "منتهية" },
];
const card = [
  "space-y-3 rounded-[24px] border border-[var(--codiq-border)]",
  "bg-[var(--codiq-surface)] p-5 shadow-sm",
].join(" ");

function useInbox(storeSlug: string, filter: string) {
  const [items, setItems] = useState<Conversation[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [service, setService] = useState<ServiceFigures | null>(null);
  const load = useCallback(
    async (after?: string) => {
      const query = new URLSearchParams();
      if (filter) query.set("status", filter);
      if (after) query.set("cursor", after);
      try {
        const page = await call<InboxPayload>(
          `/api/merchant/stores/${encodeURIComponent(storeSlug)}/messages?${query}`
        );
        setItems((current) =>
          after ? [...(current ?? []), ...page.conversations] : page.conversations
        );
        setCursor(page.nextCursor);
        setService(page.service ?? null);
        setFailure(null);
      } catch (error) {
        setFailure((error as Error).message);
      }
    },
    [storeSlug, filter]
  );
  useEffect(() => {
    setItems(null);
    void load();
  }, [load]);
  return { items, cursor, failure, service, load };
}

function storeThreadApi(storeSlug: string, id: string): ThreadApi {
  // The store answers in words only, and it is not the one who rates.
  const calls = threadCalls({ side: "store", storeSlug, id });
  return { ...calls, send: (input) => calls.send({ body: input.body }), rate: undefined };
}

/** What Samsung measures at its desk, measured here from the store's own conversations. */
function ServiceLine({ service }: { service: ServiceFigures | null }) {
  if (!service) return null;
  const { satisfaction } = service;
  const number = (value: number | null | undefined) => (value ?? 0).toLocaleString("ar-IQ");
  const rated =
    `رضا الزبائن ${number(satisfaction.average)} من ٥، ` +
    `وحُلّت ${number(satisfaction.resolvedShare)}٪ ` +
    `(${number(satisfaction.ratings)} تقييم في ٩٠ يوماً)`;
  return (
    <p className="text-xs text-[var(--codiq-text-secondary)]" data-testid="store-service-figures">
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
        className="w-full space-y-1 rounded-2xl border border-[var(--codiq-border)] p-3 text-right"
        data-testid="store-conversation"
      >
        <span className="flex items-center justify-between gap-2 text-sm font-black">
          <span>
            {item.customer?.name ?? "زبون"}
            {item.customer?.channel === "storefront" ? (
              <span className="mr-1 text-[10px] font-semibold text-[var(--codiq-text-muted)]">
                (واجهة المتجر)
              </span>
            ) : null}
          </span>
          <span className="text-[11px] font-semibold text-[var(--codiq-text-muted)]">
            {STATUS_LABELS[item.status]}
          </span>
        </span>
        <span className="block truncate text-xs text-[var(--codiq-text-secondary)]">
          {item.lastMessage?.deleted ? "حُذفت هذه الرسالة" : item.lastMessage?.body}
        </span>
        {item.unread ? (
          <span
            className="text-[11px] font-bold text-[var(--codiq-danger)]"
            data-testid="store-conversation-unread"
          >
            رسالة جديدة
          </span>
        ) : null}
      </button>
    </li>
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
    <div className={`max-w-[720px] ${card}`} data-testid="store-messages-thread">
      <Button variant="ghost" onClick={onBack} className="gap-1 px-0">
        <ArrowRight className="h-4 w-4" /> كلّ الرسائل
      </Button>
      <MessageThread api={api} side="store" savedReplies={replies} />
    </div>
  );
}

export function StoreMessagesWorkspace({ storeSlug }: { storeSlug: string }) {
  const [filter, setFilter] = useState("waiting_store");
  const [openId, setOpenId] = useState<string | null>(() =>
    new URLSearchParams(window.location.search).get("c")
  );
  const inbox = useInbox(storeSlug, filter);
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
    <div className={`max-w-[720px] ${card}`} data-testid="store-messages">
      <h2 className="flex items-center gap-2 text-lg font-black">
        <MessagesSquare className="h-5 w-5" /> رسائل الزبائن
      </h2>
      <ServiceLine service={inbox.service} />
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
      <Failure text={inbox.failure} />
      {!inbox.items && !inbox.failure ? <LoaderCircle className="mx-auto animate-spin" /> : null}
      {inbox.items?.length === 0 ? (
        <p className="text-sm text-[var(--codiq-text-muted)]">لا محادثات هنا.</p>
      ) : null}
      <ul className="space-y-2">
        {inbox.items?.map((item) => (
          <InboxRow key={item.id} item={item} onOpen={() => setOpenId(item.id)} />
        ))}
      </ul>
      {inbox.cursor ? (
        <Button variant="outline" onClick={() => void inbox.load(inbox.cursor ?? undefined)}>
          المزيد
        </Button>
      ) : null}
      <SavedRepliesManager saved={saved} />
    </div>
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
  const send = () =>
    void call<{ conversation: Conversation }>(
      `/api/merchant/stores/${encodeURIComponent(storeSlug)}/messages`,
      { method: "POST", body: JSON.stringify({ orderId, body: text.trim() }) }
    )
      .then((page) => {
        setSent(page.conversation.id);
        setText("");
      })
      .catch((error: Error) => setFailure(error.message));
  return (
    <div className="space-y-2" data-testid="message-customer">
      <textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        maxLength={2000}
        rows={2}
        aria-label="رسالة إلى الزبون"
        placeholder="اكتب رسالة إلى الزبون عن هذا الطلب…"
        className="w-full rounded-xl border border-[var(--codiq-border)] p-2 text-sm"
      />
      <Button size="sm" disabled={!text.trim()} onClick={send}>
        أرسل إلى الزبون
      </Button>
      {sent ? (
        <a
          className="block text-xs font-bold text-[var(--codiq-accent)] underline"
          href={`/merchant/dashboard/orders/messages?c=${sent}`}
        >
          أُرسلت — افتح المحادثة من «رسائل الزبائن»
        </a>
      ) : null}
      <Failure text={failure} />
    </div>
  );
}
