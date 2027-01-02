/**
 * «رسائل التجّار ← المتاجر» — the platform's one desk with every store (ر-ب): who waits on whom,
 * a store's conversation, and a new one opened with the store found by its name. The team shares
 * the desk; the store reads «فريق Codiq».
 */
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { dashboardApi as call } from "@/lib/dashboard-api";
import { PlainThread, type PlainMessage } from "@/messaging/PlainThread";
import { useInbox } from "@/messaging/useInbox";
import { usePlainThread } from "@/messaging/usePlainThread";
import { NotRead } from "@/components/ui/not-read";
import { Notice } from "@/components/ui/notice";
import { TextAreaField } from "@/components/ui/field";
import { type Target, TargetPicker } from "@/components/platform-target";
import { useAct } from "@/hooks/useAct";
import { planTitle } from "@shared/plans/plan-name";

type DeskThread = {
  id: string;
  status: "waiting_platform" | "waiting_store" | "closed";
  store: { slug: string; name: string };
  merchantName?: string;
  /** ق-563: said beside the store, and what the list is ordered by. */
  planName?: string | null;
  unread: boolean;
  lastMessageAt: string;
};
type ThreadPage = { thread: DeskThread; messages: PlainMessage[]; nextCursor: string | null };

const STATUS: Record<DeskThread["status"], string> = {
  waiting_platform: "تنتظرنا",
  waiting_store: "بانتظار المتجر",
  closed: "منتهية",
};
const planOf = ({ planName }: DeskThread) => (planName ? ` · ${planTitle(planName)}` : "");
const FILTERS = [["", "الكلّ"], ...Object.entries(STATUS)] as const;

function OpenThread({ id, onBack }: { id: string; onBack: () => void }) {
  const url = `/api/platform/messages/threads/${encodeURIComponent(id)}`;
  const thread = usePlainThread<ThreadPage>(url);
  const { page, load, fail } = thread;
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
          {page.thread.store.name}
          {planOf(page.thread)} · {STATUS[page.thread.status]}
        </p>
      ) : null}
      <PlainThread thread={thread} messages={thread.messages} testId="desk-thread" />
    </div>
  );
}

function NewThread({ onOpened }: { onOpened: (id: string) => void }) {
  const [store, setStore] = useState<Target | null>(null);
  const [body, setBody] = useState("");
  const [failure, setFailure] = useState<string | null>(null);
  const { busy, act } = useAct(setFailure);
  const start = () =>
    act(async () => {
      setFailure(null);
      const result = await call<{ thread: { id: string } }>("/api/platform/messages/threads", {
        method: "POST",
        body: JSON.stringify({ storeSlug: store?.value, body: body.trim() }),
      });
      onOpened(result.thread.id);
    });
  return (
    <details className="space-y-2" data-testid="desk-new">
      <summary className="cursor-pointer text-sm font-black">راسل متجراً</summary>
      <TargetPicker kind="store" target={store} onChange={setStore} testId="desk-new-store" />
      <TextAreaField
        value={body}
        onChange={(event) => setBody(event.target.value)}
        rows={3}
        placeholder="الرسالة"
        aria-label="الرسالة"
        data-testid="desk-new-body"
      />
      <Button size="sm" disabled={busy || !store || !body.trim()} onClick={() => void start()}>
        إرسال
      </Button>
      <Notice tone="danger">{failure}</Notice>
    </details>
  );
}

type DeskPage = { threads: DeskThread[] };
type Desk = ReturnType<typeof useInbox<DeskThread, DeskPage>>;
const threadsOf = (page: DeskPage) => page.threads;

function DeskList({ list, onOpen }: { list: Desk; onOpen: (id: string) => void }) {
  return (
    <>
      {list.failure ? <NotRead why={list.failure} onRetry={() => void list.load()} /> : null}
      {list.rows?.length === 0 ? <p className="text-sm">لا محادثات هنا.</p> : null}
      <ul className="space-y-2">
        {list.rows?.map((thread) => (
          <li key={thread.id}>
            <button
              type="button"
              onClick={() => onOpen(thread.id)}
              className="w-full rounded-xl border border-codiq-border p-3 text-start"
              data-testid="desk-row"
            >
              <span className="font-bold">{thread.store.name}</span>
              <span className="text-xs text-codiq-text-muted">
                {" "}
                · {thread.merchantName}
                {planOf(thread)} · {STATUS[thread.status]}
                {thread.unread ? " · جديد" : ""}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <Notice tone="danger">{list.moreFailure}</Notice>
      <LoadMoreButton
        cursor={list.nextCursor}
        busy={list.loadingMore}
        onLoad={() => void list.loadMore()}
      />
    </>
  );
}

export function PlatformDesk() {
  const [filter, setFilter] = useState("waiting_platform");
  const [openId, setOpenId] = useState<string | null>(null);
  const query = filter ? `?status=${filter}` : "";
  const url = `/api/platform/messages/threads${query}`;
  const list = useInbox({ url, rowsOf: threadsOf, paused: Boolean(openId) });
  if (openId)
    return (
      <OpenThread
        id={openId}
        onBack={() => {
          setOpenId(null);
          void list.load();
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
      <DeskList list={list} onOpen={setOpenId} />
      <NewThread onOpened={setOpenId} />
    </div>
  );
}
