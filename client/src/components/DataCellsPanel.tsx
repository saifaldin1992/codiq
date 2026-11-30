/**
 * ق-254 / ADR-007 — «بيئات البيانات»: where store data lives, and how many stores each serves.
 * Read-only: a store moves only by an explicit, separately-built operation, never from a screen.
 * A dedicated environment shows the NAME of the setting holding its connection; the value never
 * leaves the server.
 */
import { useEffect, useState } from "react";
import { Database } from "lucide-react";

type DataCell = {
  code: string;
  kind: string;
  kindLabel: string;
  statusLabel: string;
  connectionSetting: string | null;
  note: string | null;
  stores: number;
};

export function DataCellsPanel() {
  const [cells, setCells] = useState<DataCell[] | null>(null);
  useEffect(() => {
    void fetch("/api/platform/data-cells", { credentials: "same-origin" })
      .then((response) => (response.ok ? response.json() : null))
      .then((body) => setCells(body?.cells ?? []))
      .catch(() => setCells([]));
  }, []);
  if (!cells?.length) return null;
  return (
    <section
      data-testid="platform-data-cells"
      className="rounded-[24px] border border-[var(--codiq-border)] bg-[var(--codiq-surface)] p-5 shadow-sm"
    >
      <p className="mb-1 flex items-center gap-2 text-sm font-bold text-[var(--codiq-text)]">
        <Database className="h-4 w-4 text-[var(--codiq-accent)]" /> بيئات البيانات
      </p>
      <p className="mb-3 text-xs leading-6 text-[var(--codiq-text-muted)]">
        أين تُحفظ بيانات كلّ متجر. كلّ المتاجر في البيئة المشتركة إلى أن يُنقل متجرٌ بطلبٍ صريح.
      </p>
      <div className="space-y-2">
        {cells.map((cell) => (
          <div
            key={cell.code}
            data-testid={`platform-data-cell-${cell.code}`}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--codiq-surface-sunken)] px-3 py-2"
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[var(--codiq-text)]">
                {cell.kindLabel} · <span dir="ltr">{cell.code}</span>
              </p>
              <p className="text-[11px] text-[var(--codiq-text-muted)]">
                {cell.statusLabel}
                {cell.connectionSetting ? (
                  <>
                    {" · "}
                    <span dir="ltr">{cell.connectionSetting}</span>
                  </>
                ) : null}
              </p>
            </div>
            <span className="rounded-full bg-[var(--codiq-accent-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--codiq-accent)]">
              {cell.stores} متجر
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
