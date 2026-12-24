/**
 * «مراجعة الريلز» — the owner watches each store's video before it reaches the
 * market and approves it, or rejects it with a reason the store sees.
 */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { useAct } from "@/hooks/useAct";
import { usePaged } from "@/messaging/usePaged";
import { dashboardApi as call } from "@/lib/dashboard-api";
import { t } from "@/i18n";
import { dayTime } from "@/lib/locale";
import { LoadingSkeleton } from "@/components/ui/skeleton";
import { NotRead } from "@/components/ui/not-read";
import { Notice } from "@/components/ui/notice";
import { TextField } from "@/components/ui/field";
import { Card } from "@/components/ui/card";

type QueueReel = {
  id: string;
  caption: string | null;
  status: string;
  decisionNote: string | null;
  createdAt: string;
  videoByteSize: number;
  store: { slug: string; name: string };
  product: { id: string; name: string } | null;
};
const TABS = [
  ["pending", "بانتظار المراجعة"],
  ["approved", "منشورة"],
  ["rejected", "مرفوضة"],
] as const;

export function PlatformMarketReelsPanel() {
  const [status, setStatus] = useState<(typeof TABS)[number][0]>("pending");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const url = `/api/platform/market/reels?status=${status}&limit=30`;
  const list = usePaged<QueueReel>(url, "reels");
  const reels = list.rows;
  const { busy, act } = useAct(setFailure);
  const decide = (reel: QueueReel, approve: boolean) =>
    act(async () => {
      setNotice(null);
      setFailure(null);
      await call(`/api/platform/market/reels/${reel.id}/decision`, {
        method: "POST",
        body: JSON.stringify({ approve, note: notes[reel.id] || undefined }),
      });
      setNotice(approve ? "نُشر الفيديو في السوق." : "رُفض الفيديو وأُبلغ المتجر بالسبب.");
      await list.reload();
    });
  return (
    <div className="max-w-[1030px] space-y-4" data-testid="platform-market-reels">
      <Notice tone="danger" testId="platform-reels-error">{failure}</Notice>
      <Notice tone="success" testId="platform-reels-notice">{notice}</Notice>
      <div className="flex flex-wrap gap-2">
        {TABS.map(([value, label]) => (
          <Button
            key={value}
            type="button"
            variant={status === value ? "default" : "outline"}
            onClick={() => setStatus(value)}
          >
            {label}
          </Button>
        ))}
      </div>
      {list.failure ? <NotRead why={list.failure} onRetry={() => void list.reload()} /> : null}
      {!reels ? (
        list.failure ? null : <LoadingSkeleton />
      ) : !reels.length ? (
        <p className="text-sm text-codiq-text-muted" data-testid="platform-reels-empty">
          لا فيديوهات هنا.
        </p>
      ) : (
        reels.map((reel) => (
          <Card as="section" key={reel.id} className="space-y-3" data-testid="platform-reel-row">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-sm font-black text-codiq-text">{reel.store.name}</h3>
              <span className="text-xs text-codiq-text-muted">
                {dayTime(reel.createdAt)} ·{" "}
                {t("ownerForms.megabytes", {
                  n: Math.round(reel.videoByteSize / 104857.6) / 10,
                })}
              </span>
            </div>
            {reel.caption ? (
              <p className="text-sm text-codiq-text">{reel.caption}</p>
            ) : null}
            {reel.product ? (
              <p className="text-xs text-codiq-text-secondary">
                المنتج: {reel.product.name}
              </p>
            ) : null}
            <video
              src={`/api/platform/market/reels/${encodeURIComponent(reel.id)}/video`}
              controls
              playsInline
              preload="metadata"
              className="max-h-96 rounded-2xl bg-codiq-text"
            />
            {reel.decisionNote ? (
              <p className="text-xs text-codiq-text-secondary">
                ملاحظة: {reel.decisionNote}
              </p>
            ) : null}
            {reel.status === "pending" ? (
              <div className="flex flex-wrap items-center gap-2">
                <TextField
                  value={notes[reel.id] ?? ""}
                  onChange={(event) =>
                    setNotes((current) => ({ ...current, [reel.id]: event.target.value }))
                  }
                  placeholder="سبب الرفض (يراه المتجر)"
                  maxLength={300}
                  className="min-w-[220px] flex-1"
                  data-testid="platform-reel-note"
                />
                <Button
                  type="button"
                  disabled={busy}
                  onClick={() => void decide(reel, true)}
                  data-testid="platform-reel-approve"
                >
                  موافقة ونشر
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void decide(reel, false)}
                  data-testid="platform-reel-reject"
                >
                  رفض
                </Button>
              </div>
            ) : reel.status === "approved" ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => void decide(reel, false)}
                disabled={busy || !notes[reel.id]}
                title="اكتب السبب أولاً"
              >
                إيقاف النشر
              </Button>
            ) : null}
            {reel.status === "approved" ? (
              <TextField
                value={notes[reel.id] ?? ""}
                onChange={(event) =>
                  setNotes((current) => ({ ...current, [reel.id]: event.target.value }))
                }
                placeholder="سبب الإيقاف"
                maxLength={300}
              />
            ) : null}
          </Card>
        ))
      )}
      <LoadMoreButton
        cursor={list.nextCursor}
        busy={list.busy}
        onLoad={() => void list.more()}
        testId="platform-reels-more"
      />
    </div>
  );
}
