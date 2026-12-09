/**
 * The merchant's catalog — csv. Split verbatim from ProductCatalogManager.tsx (review batch 7,
 * ت-٥);
 * ProductCatalogManager.tsx re-exports what it always exported.
 */
import { useState } from "react";
import { ShieldAlert, FileUp, LoaderCircle, FileDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiError } from "./shared";

// ---------- Phase 20B-3 (D-25): CSV import/export ----------

type CsvRowError = { row: number; column: string; code: string; message: string };

type CsvPreview = {
  totalRows: number;
  newProducts: number;
  newVariants: number;
  errors: CsvRowError[];
};

/**
 * Mandatory-preview import flow (decision §8.8): the merchant uploads a UTF-8
 * CSV, a dry-run validates every row WITHOUT writing, the row errors render as
 * a table, and only an error-free preview unlocks the all-or-nothing commit.
 */
export function CsvTransferPanel({ storeSlug }: { storeSlug?: string }) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<CsvPreview | null>(null);
  const [result, setResult] = useState<{ createdProducts: number; createdVariants: number } | null>(
    null
  );
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const base = storeSlug ? `/api/merchant/stores/${encodeURIComponent(storeSlug)}/catalog` : null;

  async function post(dryRun: boolean) {
    if (!base || !file) return;
    setBusy(true);
    setFailure(null);
    if (dryRun) {
      setPreview(null);
      setResult(null);
    }
    try {
      const form = new FormData();
      form.append("file", file);
      const response = await fetch(`${base}/import/products${dryRun ? "?dryRun=true" : ""}`, {
        method: "POST",
        credentials: "same-origin",
        body: form,
      });
      const payload = await response.json().catch(() => null);
      if (dryRun) {
        if (!response.ok) throw new Error(apiError(payload));
        setPreview(payload as CsvPreview);
      } else if (response.ok) {
        setResult(payload as { createdProducts: number; createdVariants: number });
        setPreview(null);
        setFile(null);
      } else if (payload?.validation) {
        // The file changed between preview and commit: show the fresh row errors.
        setPreview(payload.validation as CsvPreview);
        setFailure(apiError(payload));
      } else {
        throw new Error(apiError(payload));
      }
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "تعذر معالجة الملف.");
    } finally {
      setBusy(false);
    }
  }

  if (!storeSlug || !base)
    return (
      <div
        className="rounded-[24px] border border-[var(--codiq-danger-border)] bg-[var(--codiq-danger-soft)] p-6 text-sm leading-7 text-[var(--codiq-danger-hover)]"
        dir="rtl"
      >
        <ShieldAlert className="mb-3 h-6 w-6" />
        اختر متجرًا من «متاجري» قبل الاستيراد أو التصدير.
      </div>
    );
  return (
    <div className="max-w-[1030px] space-y-5" dir="rtl">
      {failure ? (
        <p
          data-testid="csv-error"
          className="rounded-2xl bg-[var(--codiq-danger-soft)] px-4 py-3 text-sm font-semibold text-[var(--codiq-danger)]"
        >
          {failure}
        </p>
      ) : null}
      {result ? (
        <p
          data-testid="csv-import-success"
          className="rounded-2xl bg-[var(--codiq-success-soft)] px-4 py-3 text-sm font-semibold text-[var(--codiq-success)]"
        >
          تم الاستيراد بالكامل: {result.createdProducts} منتج جديد و{result.createdVariants} متغير
          إضافي داخل المتجر الحالي.
        </p>
      ) : null}
      <section className="rounded-[26px] border border-[var(--codiq-surface)] bg-[var(--codiq-surface)] p-7 shadow-[0_16px_44px_rgba(31,55,98,0.055)] sm:p-9">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[var(--codiq-accent-soft)] text-[var(--codiq-accent)]">
            <FileUp className="h-5 w-5" />
          </span>
          <div>
            <h2 className="font-bold text-[var(--codiq-text)]">استيراد منتجات من CSV</h2>
            <p className="mt-1 text-xs leading-6 text-[var(--codiq-text-muted)]">
              صف لكل متغير مع تجميع بعمود product_sku؛ أول صف لكل منتج ينشئه (إنشاء فقط — SKU
              الموجود يُرفض). حتى 2000 صف وملف 2 MB بترميز UTF-8. category_path بصيغة «أب &gt; فرع
              &gt; ورقة» حتى ثلاثة مستويات. المعاينة إلزامية والتنفيذ كل-أو-لا-شيء.
            </p>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <input
            type="file"
            accept=".csv,text/csv"
            data-testid="csv-file-input"
            onChange={(event) => {
              setFile(event.target.files?.[0] ?? null);
              setPreview(null);
              setResult(null);
              setFailure(null);
            }}
            className="block text-xs text-[var(--codiq-text-muted)]"
          />
          <Button
            type="button"
            disabled={!file || busy}
            data-testid="csv-dryrun"
            onClick={() => void post(true)}
            className="rounded-xl bg-[var(--codiq-accent)]"
          >
            {busy ? (
              <LoaderCircle className="ml-2 h-4 w-4 animate-spin" />
            ) : (
              <FileUp className="ml-2 h-4 w-4" />
            )}
            فحص الملف (معاينة)
          </Button>
          <Button
            type="button"
            disabled={!file || busy || !preview || preview.errors.length > 0}
            data-testid="csv-commit"
            onClick={() => void post(false)}
            className="rounded-xl bg-[var(--codiq-success)] hover:bg-[var(--codiq-success-hover)]"
          >
            تأكيد الاستيراد
          </Button>
        </div>
        {preview ? (
          <div className="mt-5 space-y-3">
            <p
              data-testid="csv-dryrun-summary"
              className="rounded-2xl bg-[var(--codiq-canvas)] px-4 py-3 text-sm font-semibold text-[#35577F]"
            >
              المعاينة: {preview.totalRows} صف بيانات — {preview.newProducts} منتج جديد و
              {preview.newVariants} متغير إضافي ·{" "}
              {preview.errors.length
                ? `${preview.errors.length} خطأ يمنع الاستيراد`
                : "لا أخطاء — يمكن تأكيد الاستيراد"}
              .
            </p>
            {preview.errors.length ? (
              <div className="overflow-x-auto rounded-2xl border border-[var(--codiq-danger-border)]">
                <table
                  className="w-full min-w-[520px] text-right text-sm"
                  data-testid="csv-errors-table"
                >
                  <thead>
                    <tr className="bg-[var(--codiq-danger-soft)] text-[11px] font-bold text-[var(--codiq-danger-hover)]">
                      <th className="px-3 py-2">الصف</th>
                      <th className="px-3 py-2">العمود</th>
                      <th className="px-3 py-2">الخطأ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.errors.map((error, index) => (
                      <tr
                        key={`${error.row}-${error.column}-${index}`}
                        className="border-t border-[#F7E2E0]"
                      >
                        <td className="px-3 py-2 font-bold text-[#7D3A34]" dir="ltr">
                          {error.row}
                        </td>
                        <td className="px-3 py-2 text-xs text-[#7D3A34]" dir="ltr">
                          {error.column}
                        </td>
                        <td className="px-3 py-2 text-xs leading-6 text-[#7D3A34]">
                          {error.message}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
        ) : null}
      </section>
      <section className="rounded-[26px] border border-[var(--codiq-surface)] bg-[var(--codiq-surface)] p-7 shadow-[0_16px_44px_rgba(31,55,98,0.055)] sm:p-9">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[var(--codiq-accent-soft)] text-[var(--codiq-accent)]">
            <FileDown className="h-5 w-5" />
          </span>
          <div>
            <h2 className="font-bold text-[var(--codiq-text)]">تصدير المنتجات</h2>
            <p className="mt-1 text-xs leading-6 text-[var(--codiq-text-muted)]">
              ملف CSV ببث تدريجي بنفس أعمدة الاستيراد (يعاد استيراده كما هو) مع BOM لسلامة العربية
              في Excel.
            </p>
          </div>
        </div>
        <a
          data-testid="csv-export-products"
          href={`${base}/export/products.csv`}
          download
          className="mt-5 inline-flex items-center gap-2 rounded-xl border border-[var(--codiq-border-strong)] bg-[var(--codiq-surface)] px-4 py-2.5 text-sm font-bold text-[var(--codiq-accent)] transition hover:bg-[var(--codiq-canvas)]"
        >
          <FileDown className="h-4 w-4" />
          تنزيل products.csv
        </a>
      </section>
    </div>
  );
}
