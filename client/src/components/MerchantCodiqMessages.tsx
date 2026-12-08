/**
 * «رسائل Codiq» — the merchant's side of the platform channel (ر-ب): the platform's notices to him,
 * and THIS store's conversation with the platform. A merchant with two stores has two
 * conversations, each on its own store's page — as he has two inboxes of customers.
 */
import { useState } from "react";
import { Megaphone, MessagesSquare } from "lucide-react";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { dashboardApi as call } from "@/lib/dashboard-api";
import { PlainThread, type PlainMessage } from "@/messaging/PlainThread";
import { usePaged } from "@/messaging/usePaged";
import { usePlainThread } from "@/messaging/usePlainThread";

type Notice = { id: string; title: string; body: string; read: boolean; createdAt: string };
type ThreadPage = {
  thread: { status: string } | null;
  messages: PlainMessage[];
  nextCursor: string | null;
};
const card = [
  "space-y-3 rounded-[24px] border border-[var(--codiq-border)]",
  "bg-[var(--codiq-surface)] p-5 shadow-sm",
].join(" ");

const ABOUT = [
  "للحساب والاشتراك والتسويات والتوثيق.",
  "يقرؤها فريق المنصّة ويردّ هنا، ويصلك بريد إن لم تقرأ ردّه خلال نصف ساعة.",
].join(" ");

function Notices() {
  const list = usePaged<Notice>("/api/merchant/broadcasts", "broadcasts");
  const [opened, setOpened] = useState<Set<string>>(new Set());
  const open = (notice: Notice) => {
    setOpened((current) => new Set(current).add(notice.id));
    if (!notice.read)
      void call(`/api/merchant/broadcasts/${encodeURIComponent(notice.id)}/read`, {
        method: "POST",
      });
  };
  return (
    <section className={card} data-testid="codiq-notices">
      <h2 className="flex items-center gap-2 text-lg font-black">
        <Megaphone className="h-5 w-5" /> إعلانات Codiq
      </h2>
      {list.rows?.length === 0 ? <p className="text-sm">لا إعلانات.</p> : null}
      <ul className="space-y-2">
        {list.rows?.map((notice) => (
          <li key={notice.id} className="rounded-xl border border-[var(--codiq-border)] p-3">
            <button
              type="button"
              onClick={() => open(notice)}
              className="w-full text-start font-bold"
              data-testid="codiq-notice"
            >
              {notice.title}
              {!notice.read && !opened.has(notice.id) ? (
                <span className="ms-2 text-xs text-[var(--codiq-accent)]">جديد</span>
              ) : null}
            </button>
            {opened.has(notice.id) ? (
              <p className="mt-1 whitespace-pre-wrap text-sm">{notice.body}</p>
            ) : null}
          </li>
        ))}
      </ul>
      <LoadMoreButton cursor={list.nextCursor} busy={list.busy} onLoad={list.more} />
    </section>
  );
}

function StoreConversation({ storeSlug }: { storeSlug: string }) {
  const url = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/platform-thread`;
  const { page, failure, send } = usePlainThread<ThreadPage>(url);
  return (
    <section className={card} data-testid="codiq-conversation">
      <h2 className="flex items-center gap-2 text-lg font-black">
        <MessagesSquare className="h-5 w-5" /> محادثة المتجر مع فريق Codiq
      </h2>
      <p className="text-xs text-[var(--codiq-text-muted)]">{ABOUT}</p>
      {failure ? <p className="text-sm text-[var(--codiq-danger)]">{failure}</p> : null}
      {page ? (
        <PlainThread
          messages={page.messages}
          onSend={send}
          placeholder="اكتب إلى فريق Codiq"
          testId="codiq-thread"
        />
      ) : null}
    </section>
  );
}

export function MerchantCodiqMessages({ storeSlug }: { storeSlug: string }) {
  return (
    <div className="max-w-[720px] space-y-4">
      <StoreConversation storeSlug={storeSlug} />
      <Notices />
    </div>
  );
}
