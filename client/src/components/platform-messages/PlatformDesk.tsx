/**
 * «رسائل التجّار ← المتاجر» — the platform's one desk with every store (ر-ب): who waits on whom,
 * a store's conversation, and a new one opened by the store's address. The team shares the desk;
 * the store reads «فريق Codiq».
 */
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { dashboardApi as call } from "@/lib/dashboard-api";
import { PlainThread, type PlainMessage } from "@/messaging/PlainThread";
import { usePaged } from "@/messaging/usePaged";
import { usePlainThread } from "@/messaging/usePlainThread";

type DeskThread = {
  id: string;
  status: "waiting_platform" | "waiting_store" | "closed";
  store: { slug: string; name: string };
  merchantName?: string;
  unread: boolean;
  lastMessageAt: string;
};
type ThreadPage = { thread: DeskThread; messages: PlainMessage[]; nextCursor: string | null };

const STATUS: Record<DeskThread["status"], string> = {
  waiting_platform: "تنتظرنا",
  waiting_store: "بانتظار المتجر",
  closed: "منتهية",
};
const FILTERS = [["", "الكلّ"], ...Object.entries(STATUS)] as const;
const input =
  "w-full rounded-xl border border-[var(--codiq-border)] bg-[var(--codiq-surface)] p-2 text-sm";

function OpenThread({ id, onBack }: { id: string; onBack: () => void }) {
  const url = `/api/platform/messages/threads/${encodeURIComponent(id)}`;
  const { page, failure, load, send, fail } = usePlainThread<ThreadPage>(url);
  const close = () =>
    void call(`${url}/close`, { method: "POST" })
      .then(() => load())
      .catch(fail);
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" onClick={onBack} className="gap-1 px-0">
          <ArrowRight className="h-4 w-4" /> كلّ المتاجر
        </Button>
        {page && page.thread.status !== "closed" ? (
          <Button size="sm" variant="outline" onClick={close} data-testid="desk-close">
            إنهاء
          </Button>
        ) : null}
      </div>
      {page ? (
        <p className="text-sm font-black">
          {page.thread.store.name} · {STATUS[page.thread.status]}
        </p>
      ) : null}
      {failure ? <p className="text-sm text-[var(--codiq-danger)]">{failure}</p> : null}
      {page ? <PlainThread messages={page.messages} onSend={send} testId="desk-thread" /> : null}
    </div>
  );
}

function NewThread({ onOpened }: { onOpened: (id: string) => void }) {
  const [storeSlug, setStoreSlug] = useState("");
  const [body, setBody] = useState("");
  const [failure, setFailure] = useState<string | null>(null);
  const start = () =>
    void call<{ thread: { id: string } }>("/api/platform/messages/threads", {
      method: "POST",
      body: JSON.stringify({ storeSlug: storeSlug.trim(), body: body.trim() }),
    })
      .then((result) => onOpened(result.thread.id))
      .catch((error: Error) => setFailure(error.message));
  return (
    <details className="space-y-2" data-testid="desk-new">
      <summary className="cursor-pointer text-sm font-black">راسل متجراً</summary>
      <input
        value={storeSlug}
        onChange={(event) => setStoreSlug(event.target.value)}
        placeholder="عنوان المتجر (slug)"
        aria-label="عنوان المتجر"
        dir="ltr"
        className={input}
        data-testid="desk-new-store"
      />
      <textarea
        value={body}
        onChange={(event) => setBody(event.target.value)}
        rows={3}
        placeholder="الرسالة"
        aria-label="الرسالة"
        className={input}
        data-testid="desk-new-body"
      />
      <Button size="sm" disabled={!storeSlug.trim() || !body.trim()} onClick={start}>
        إرسال
      </Button>
      {failure ? <p className="text-sm text-[var(--codiq-danger)]">{failure}</p> : null}
    </details>
  );
}

export function PlatformDesk() {
  const [filter, setFilter] = useState("waiting_platform");
  const [openId, setOpenId] = useState<string | null>(null);
  const query = filter ? `?status=${filter}` : "";
  const list = usePaged<DeskThread>(`/api/platform/messages/threads${query}`, "threads");
  if (openId)
    return (
      <OpenThread
        id={openId}
        onBack={() => {
          setOpenId(null);
          void list.reload();
        }}
      />
    );
  return (
    <div className="space-y-3" data-testid="platform-desk">
      <div className="flex flex-wrap gap-2">
        {FILTERS.map(([value, label]) => (
          <Button
            key={value}
            size="sm"
            variant={filter === value ? "default" : "outline"}
            onClick={() => setFilter(value)}
          >
            {label}
          </Button>
        ))}
      </div>
      {list.failure ? <p className="text-sm text-[var(--codiq-danger)]">{list.failure}</p> : null}
      {list.rows?.length === 0 ? <p className="text-sm">لا محادثات هنا.</p> : null}
      <ul className="space-y-2">
        {list.rows?.map((thread) => (
          <li key={thread.id}>
            <button
              type="button"
              onClick={() => setOpenId(thread.id)}
              className="w-full rounded-xl border border-[var(--codiq-border)] p-3 text-start"
              data-testid="desk-row"
            >
              <span className="font-bold">{thread.store.name}</span>
              <span className="text-xs text-[var(--codiq-text-muted)]">
                {" "}
                · {thread.merchantName} · {STATUS[thread.status]}
                {thread.unread ? " · جديد" : ""}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <LoadMoreButton cursor={list.nextCursor} busy={list.busy} onLoad={list.more} />
      <NewThread onOpened={setOpenId} />
    </div>
  );
}
