import { Button } from "@/components/ui/button";
import { QueueRow } from "./QueueRow";
import { money, TillDialog } from "./shared";
import type { TillView } from "./use-till";

/** Every ticket rung on this device, its state, and its receipt. */
export function QueueDrawer({
  till: { queueOpen, closeQueue, queueState, queue, printer },
}: {
  till: TillView;
}) {
  return (
    queueOpen && (
      <TillDialog label="سجل المزامنة" testId="till-queue-drawer" panel="queue">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold">سجل المزامنة</h2>
          <Button
            variant="ghost"
            size="sm"
            data-testid="till-queue-close"
            className="text-xs font-bold text-codiq-text-muted"
            onClick={closeQueue}
          >
            إغلاق (Esc)
          </Button>
        </div>
        {queueState.records.length === 0 ? (
          <p className="rounded-2xl bg-codiq-surface-sunken px-4 py-6 text-center text-xs leading-6 text-codiq-text-muted">
            لا بيعات في السجل بعد.
          </p>
        ) : (
          <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto pe-1">
            {queueState.records
              .slice()
              .reverse()
              .map((record) => (
                <QueueRow
                  key={record.ticketId}
                  record={record}
                  onRetry={() => void queue.retryTicket(record.ticketId)}
                  onPrint={() => printer.printSale(record)}
                />
              ))}
          </ul>
        )}
        <p className="mt-3 text-center text-[11px] leading-5 text-codiq-text-muted">
          يحفظ هذا الجهاز نسخة من المنتجات حتى {money.format(500)} منتج كحدّ أقصى — ما بعدها لا يظهر
          في البيع دون اتصال.
        </p>
      </TillDialog>
    )
  );
}
