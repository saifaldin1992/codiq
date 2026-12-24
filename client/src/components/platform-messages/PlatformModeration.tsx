/**
 * «البلاغات والتصعيد» — the moderators' desk (ر-ب, `messages.moderate`). A report shows the one
 * message reported; an escalated conversation opens whole, and the server writes every opening to
 * the audit log — the screen says so before the moderator opens one.
 */
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { dashboardApi as call } from "@/lib/dashboard-api";
import { PlainThread, type PlainMessage } from "@/messaging/PlainThread";
import { usePaged } from "@/messaging/usePaged";
import { usePlainThread } from "@/messaging/usePlainThread";
import { askFirst } from "@/components/ui/confirm-dialog";
import { Notice } from "@/components/ui/notice";
import { NotRead } from "@/components/ui/not-read";
import { useAct } from "@/hooks/useAct";

type Report = {
  id: string;
  reason: "abuse" | "spam" | "fraud" | "other";
  note: string | null;
  reporterKind: "shopper" | "customer" | "store";
  store: { slug: string; name: string };
  message: { authorKind: string; body: string; removed: boolean };
};
type Escalation = {
  id: string;
  escalatedAt: string;
  escalatedBy: "shopper" | "customer" | "store";
  escalationReason: string;
  escalationResolvedAt: string | null;
  store: { name: string };
};
const REASONS = { abuse: "إساءة", spam: "إزعاج", fraud: "احتيال", other: "أخرى" } as const;
const PARTY = { shopper: "الزبون", customer: "الزبون", store: "المتجر" } as const;
const AUTHORS: Record<string, string> = {
  shopper: "الزبون",
  customer: "الزبون",
  merchant: "المتجر",
  staff: "موظّف المتجر",
  assistant: "المساعد الآليّ",
  support: "دعم كودك",
};
const box = "rounded-xl border border-codiq-border p-3";

export function ReportsQueue() {
  const list = usePaged<Report>("/api/platform/messages/reports?status=open", "reports");
  const [failure, setFailure] = useState<string | null>(null);
  const { busy, act } = useAct(setFailure);
  const decide = (id: string, decision: "remove" | "dismiss") =>
    void act(async () => {
      setFailure(null);
      if (decision === "remove" && !(await askFirst("reportedMessage"))) return;
      await call(`/api/platform/messages/reports/${encodeURIComponent(id)}/decision`, {
        method: "POST",
        body: JSON.stringify({ decision }),
      });
      await list.reload();
    });
  return (
    <div className="space-y-2" data-testid="reports-queue">
      <Notice tone="danger">{failure}</Notice>
      {list.failure ? <NotRead why={list.failure} onRetry={() => void list.reload()} /> : null}
      {list.rows?.length === 0 ? <p className="text-sm">لا بلاغات مفتوحة.</p> : null}
      {list.rows?.map((report) => (
        <div key={report.id} className={box} data-testid="report-row">
          <p className="text-xs text-codiq-text-muted">
            {report.store.name} · أبلغ {PARTY[report.reporterKind]} · {REASONS[report.reason]}
            {report.note ? ` — ${report.note}` : ""}
          </p>
          <p className="mt-1 whitespace-pre-wrap text-sm">
            <b>{AUTHORS[report.message.authorKind]}:</b> {report.message.body}
          </p>
          <div className="mt-2 flex gap-2">
            <Button
              size="sm"
              variant="destructive"
              disabled={busy}
              onClick={() => decide(report.id, "remove")}
            >
              احذف الرسالة
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => decide(report.id, "dismiss")}
            >
              لا مخالفة
            </Button>
          </div>
        </div>
      ))}
      <LoadMoreButton cursor={list.nextCursor} busy={list.busy} onLoad={list.more} />
    </div>
  );
}

type Opened = {
  conversation: { customerName: string; store: { name: string } };
  messages: (PlainMessage & { authorKind: string })[];
  nextCursor: string | null;
};

function EscalatedThread({ id, onBack }: { id: string; onBack: () => void }) {
  const url = `/api/platform/messages/escalations/${encodeURIComponent(id)}`;
  const thread = usePlainThread<Opened>(url, false); // each reading is written in the audit log
  const { page, fail } = thread;
  const { busy, act } = useAct((why) => fail(new Error(why)));
  const resolve = () =>
    void act(async () => {
      await call(`${url}/resolve`, { method: "POST" });
      onBack();
    });
  const messages = thread.messages.map((m) => ({ ...m, author: AUTHORS[m.authorKind] }));
  return (
    <div className="space-y-3" data-testid="escalated-thread">
      <div className="flex items-center justify-between">
        <Button variant="ghost" onClick={onBack} className="gap-1 px-0">
          <ArrowRight className="h-4 w-4" /> المرفوعة
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={resolve}
          data-testid="escalation-resolve"
        >
          أنهِ المتابعة
        </Button>
      </div>
      {page ? (
        <p className="text-sm font-black">
          {page.conversation.store.name} ↔ {page.conversation.customerName}
        </p>
      ) : null}
      <PlainThread thread={thread} messages={messages} testId="support-thread" />
    </div>
  );
}

export function EscalationsQueue() {
  const [openId, setOpenId] = useState<string | null>(null);
  const list = usePaged<Escalation>("/api/platform/messages/escalations?state=open", "escalations");
  if (openId)
    return (
      <EscalatedThread
        id={openId}
        onBack={() => {
          setOpenId(null);
          void list.reload();
        }}
      />
    );
  return (
    <div className="space-y-2" data-testid="escalations-queue">
      <p className="text-xs text-codiq-text-muted">
        فتح محادثة مرفوعة يُسجَّل في سجلّ التدقيق باسمك، وكذلك كلّ ردّ وإنهاء.
      </p>
      {list.failure ? <NotRead why={list.failure} onRetry={() => void list.reload()} /> : null}
      {list.rows?.length === 0 ? <p className="text-sm">لا محادثات مرفوعة.</p> : null}
      {list.rows?.map((row) => (
        <button
          key={row.id}
          type="button"
          onClick={() => setOpenId(row.id)}
          className={`${box} w-full text-start`}
          data-testid="escalation-row"
        >
          <p className="text-sm font-bold">{row.store.name}</p>
          <p className="text-xs text-codiq-text-muted">
            رفعها {PARTY[row.escalatedBy]}: {row.escalationReason}
          </p>
        </button>
      ))}
      <LoadMoreButton cursor={list.nextCursor} busy={list.busy} onLoad={list.more} />
    </div>
  );
}
