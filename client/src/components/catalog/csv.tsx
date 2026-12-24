/**
 * The products file (ق-495): the merchant fills the ready one in Excel and sends it back. It is
 * checked first without writing anything (decision §8.8), its mistakes are listed by the row and
 * the column he sees in Excel, and a file with none goes in whole.
 */
import "@/i18n/for-product-sheet"; // first: its words
import { type ReactNode, useState } from "react";
import { FileDown, FileUp, LoaderCircle } from "lucide-react";
import { productSheetColumnName } from "@shared/merchant/product-sheet";
import { FileField } from "@/components/ui/file-field";
import { Button, buttonLook } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { apiError } from "./shared";
import { FullExportCard } from "./full-export";
import { IconTile } from "@/components/ui/icon-tile";
import { Card } from "@/components/ui/card";
import { t } from "@/i18n";
import { failureText } from "@/lib/dashboard-api";
import { num } from "@/lib/locale";
import { exchange } from "@/lib/net";

type SheetError = { row: number; column: string; code: string; message: string };
type Preview = {
  totalRows: number;
  newProducts: number;
  newVariants: number;
  errors: SheetError[];
};
type Added = { createdProducts: number; createdVariants: number };

/** The server's ceiling for one file (csv-transfer.service.ts). */
const MAX_ROWS = 2000;
const EXCEL = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

function useProductSheet(url: string) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [added, setAdded] = useState<Added | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const pick = (next: File | null) => {
    setFile(next);
    setPreview(null);
    setAdded(null);
    setFailure(null);
  };

  async function send(dryRun: boolean) {
    if (!file) return;
    setBusy(true);
    setFailure(null);
    const form = new FormData();
    form.append("file", file);
    try {
      const { ok, payload } = await exchange<{ validation?: Preview } | null>(
        `${url}${dryRun ? "?dryRun=true" : ""}`,
        { method: "POST", body: form }
      );
      if (ok && dryRun) setPreview(payload as Preview);
      else if (ok) {
        pick(null);
        setAdded(payload as Added);
      } else {
        // The store changed between the check and the import: its fresh mistakes.
        if (!dryRun && payload?.validation) setPreview(payload.validation);
        setFailure(apiError(payload));
      }
    } catch (error) {
      setFailure(failureText(error, t("productSheet.failed")));
    } finally {
      setBusy(false);
    }
  }
  return { file, pick, preview, added, busy, failure, send };
}

type Sheet = ReturnType<typeof useProductSheet>;

function CardHead(props: { icon: typeof FileUp; title: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <IconTile icon={props.icon} />
      <div>
        <h2 className="font-bold text-codiq-text">{props.title}</h2>
        <div className="mt-1 space-y-1 text-xs leading-6 text-codiq-text-muted">
          {props.children}
        </div>
      </div>
    </div>
  );
}

function Mistakes({ errors }: { errors: SheetError[] }) {
  return (
    <ul
      className="divide-y divide-codiq-border rounded-2xl border border-codiq-danger-border text-sm"
      data-testid="csv-errors-table"
    >
      {errors.map((error, index) => (
        <li key={index} className="space-y-1 px-3 py-2 text-codiq-danger-on-soft">
          <p className="font-bold">
            {t("productSheet.errors.row")} {num(error.row)} · {t("productSheet.errors.column")}{" "}
            «{productSheetColumnName(error.column)}»
          </p>
          <p className="text-xs leading-6">{error.message}</p>
        </li>
      ))}
    </ul>
  );
}

function Found({ preview }: { preview: Preview }) {
  const { errors } = preview;
  return (
    <div className="mt-5 space-y-3">
      <p
        data-testid="csv-dryrun-summary"
        className="rounded-2xl bg-codiq-canvas px-4 py-3 text-sm font-semibold text-codiq-text-secondary"
      >
        {errors.length
          ? t("productSheet.wrong", { count: num(errors.length) })
          : `${t("productSheet.found", {
              rows: num(preview.totalRows),
              products: num(preview.newProducts),
              variants: num(preview.newVariants),
            })} ${t("productSheet.clean")}`}
      </p>
      {errors.length ? <Mistakes errors={errors} /> : null}
    </div>
  );
}

function SheetActions({ sheet }: { sheet: Sheet }) {
  const { file, busy, preview } = sheet;
  const Icon = busy ? LoaderCircle : FileUp;
  return (
    <div className="mt-5 flex flex-wrap items-center gap-3">
      <FileField
        aria-label={t("productSheet.file")}
        accept={`.xlsx,.csv,${EXCEL},text/csv`}
        data-testid="csv-file-input"
        onChange={(event) => sheet.pick(event.target.files?.[0] ?? null)}
        className="w-auto max-w-full"
      />
      <Button
        type="button"
        disabled={!file || busy}
        data-testid="csv-dryrun"
        onClick={() => void sheet.send(true)}
        className="bg-codiq-accent"
      >
        <Icon className={`ml-2 h-4 w-4 ${busy ? "animate-spin" : ""}`} />
        {t("productSheet.check")}
      </Button>
      <Button
        type="button"
        disabled={!file || busy || !preview || preview.errors.length > 0}
        data-testid="csv-commit"
        onClick={() => void sheet.send(false)}
        className="bg-codiq-success hover:bg-codiq-success-hover"
      >
        {t("productSheet.commit")}
      </Button>
    </div>
  );
}

function ImportCard({ sheet, ready }: { sheet: Sheet; ready: string }) {
  return (
    <Card as="section" look="xl">
      <CardHead icon={FileUp} title={t("productSheet.import.title")}>
        <p>{t("productSheet.import.body")}</p>
        <p>{t("productSheet.import.rules", { rows: num(MAX_ROWS) })}</p>
      </CardHead>
      <a
        data-testid="csv-template"
        href={ready}
        download
        className={buttonLook({ variant: "outline-accent", className: "mt-4" })}
      >
        <FileDown className="h-4 w-4" />
        {t("productSheet.template")}
      </a>
      <SheetActions sheet={sheet} />
      {sheet.preview ? <Found preview={sheet.preview} /> : null}
    </Card>
  );
}

function Transfer({ storeSlug }: { storeSlug: string }) {
  const store = `/api/merchant/stores/${encodeURIComponent(storeSlug)}`;
  const sheet = useProductSheet(`${store}/catalog/import/products`);
  const { failure, added } = sheet;
  return (
    <div className="max-w-[1030px] space-y-5">
      <Notice tone="danger" testId="csv-error">
        {failure}
      </Notice>
      {added ? (
        <Notice tone="success" testId="csv-import-success">
          {t("productSheet.added", {
            products: num(added.createdProducts),
            variants: num(added.createdVariants),
          })}
        </Notice>
      ) : null}
      <ImportCard sheet={sheet} ready={`${store}/export/products-ready.xlsx`} />
      <Card as="section" look="xl">
        <CardHead icon={FileDown} title={t("productSheet.export.title")}>
          <p>{t("productSheet.export.body")}</p>
        </CardHead>
        <a
          data-testid="csv-export-products"
          href={`${store}/export/products.xlsx`}
          download
          className={buttonLook({ variant: "outline-accent", className: "mt-5" })}
        >
          <FileDown className="h-4 w-4" />
          {t("productSheet.export.action")}
        </a>
      </Card>
      <FullExportCard storeSlug={storeSlug} />
    </div>
  );
}

export function CsvTransferPanel({ storeSlug }: { storeSlug?: string }) {
  if (!storeSlug) return <Notice tone="danger">{t("productSheet.pickStore")}</Notice>;
  return <Transfer storeSlug={storeSlug} />;
}
