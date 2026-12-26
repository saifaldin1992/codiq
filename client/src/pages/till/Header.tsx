import {
  Banknote,
  CloudOff,
  LayoutDashboard,
  LoaderCircle,
  MonitorSmartphone,
  Undo2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { IconTile } from "@/components/ui/icon-tile";
import { DAY_MS, money, relativeAge } from "./shared";
import { t } from "@/i18n";
import type { TillView } from "./use-till";

/** The counter's top line: the queue's state, the device, and the way out. */
export function TillHeader({ till }: { till: TillView }) {
  const { slug, device, devices, setChoosing, askToLeave } = till;
  return (
    <header className="sticky top-0 z-40 border-b border-codiq-border bg-codiq-surface">
      <div className="mx-auto flex w-full max-w-[1400px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <IconTile icon={Banknote} />
          <div>
            <h1 className="text-base font-bold leading-tight">الكاشير</h1>
            <p className="text-xs text-codiq-text-muted" dir="ltr">
              {slug}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <QueueState till={till} />
          <QueueCounters till={till} />
          {device && (
            <span className="flex items-center gap-2 rounded-xl border border-codiq-border bg-codiq-surface-sunken px-3 py-1.5 text-xs font-semibold text-codiq-text-secondary">
              <MonitorSmartphone className="h-4 w-4 text-codiq-accent" />
              {device.label}
              <span className="font-bold tracking-widest text-codiq-accent-on-soft" dir="ltr">
                {device.deviceShort}
              </span>
            </span>
          )}
          {device && (devices?.length ?? 0) > 1 && (
            <Button
              variant="ghost"
              size="sm"
              data-testid="till-change-device"
              className="text-xs font-bold text-codiq-text-muted"
              onClick={() => setChoosing(true)}
            >
              تغيير الجهاز
            </Button>
          )}
          {device && <DeskButtons till={till} />}
          <Button
            variant="outline"
            size="xs"
            type="button"
            onClick={askToLeave}
            data-testid="till-exit"
          >
            <LayoutDashboard className="h-3.5 w-3.5" /> خروج إلى اللوحة
          </Button>
        </div>
      </div>
    </header>
  );
}

/** The pages beside the sale: a return, for whoever may, and the end of the day. */
function DeskButtons({ till: { printer, openDesk } }: { till: TillView }) {
  return (
    <>
      {printer.mayReturn && (
        <Button
          variant="outline"
          size="xs"
          data-testid="till-return"
          onClick={() => openDesk("return")}
        >
          <Undo2 className="h-3.5 w-3.5" /> {t("till.return")}
        </Button>
      )}
      <Button
        variant="outline"
        size="xs"
        data-testid="till-close-day"
        onClick={() => openDesk("close")}
      >
        {t("till.close")}
      </Button>
    </>
  );
}

function QueueState({
  till: { queueState, submitting, showOfflinePill, catalogAt },
}: {
  till: TillView;
}) {
  return queueState.halt === "gone" ? (
    <span
      data-testid="till-queue-pill"
      className="flex items-center gap-2 rounded-xl bg-codiq-danger-soft px-3 py-1.5 text-xs font-bold text-codiq-danger"
    >
      <CloudOff className="h-4 w-4 shrink-0" /> {t("till.deviceUnknown")}
    </span>
  ) : queueState.flushing && queueState.pending > 0 && !submitting ? (
    <span
      data-testid="till-queue-pill"
      className="flex items-center gap-2 rounded-xl bg-codiq-accent-soft px-3 py-1.5 text-xs font-bold text-codiq-accent-on-soft"
    >
      <LoaderCircle className="h-4 w-4 shrink-0 animate-spin" /> جارٍ المزامنة (
      <span className="tabular-nums">{money.format(queueState.pending)}</span>)
    </span>
  ) : showOfflinePill ? (
    <span
      data-testid="till-queue-pill"
      className="flex items-center gap-2 rounded-xl bg-codiq-warning-soft px-3 py-1.5 text-xs font-bold text-codiq-warning"
    >
      <CloudOff className="h-4 w-4 shrink-0" />
      <span>
        غير متصل — البيع مستمر
        {catalogAt !== null ? ` من منتجات محفوظة ${relativeAge(catalogAt)}` : ""}
        {catalogAt !== null && Date.now() - catalogAt > DAY_MS
          ? " · الأسعار وأرقام المخزون قد تكون قديمة"
          : ""}
      </span>
    </span>
  ) : null;
}

function QueueCounters({ till: { queueState, setQueueOpen } }: { till: TillView }) {
  return (
    queueState.records.length > 0 && (
      <Button
        variant="outline"
        size="xs"
        type="button"
        data-testid="till-queue-counters"
        onClick={() => setQueueOpen(true)}
      >
        <span>
          مؤكدة <span className="tabular-nums">{money.format(queueState.confirmed)}</span>
        </span>
        <span>
          · معلّقة <span className="tabular-nums">{money.format(queueState.pending)}</span>
        </span>
        {queueState.failed > 0 && (
          <span className="text-codiq-danger">
            · فشلت <span className="tabular-nums">{money.format(queueState.failed)}</span>
          </span>
        )}
      </Button>
    )
  );
}
