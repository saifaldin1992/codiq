/**
 * Ideas study ح-6 — «استعادة من نسخة»: the owner uploads the ZIP the full copy gave him, sees what
 * it would add (the server's dry run), and only then restores. Restore only adds what the store
 * is missing — products and their pictures — and never writes orders, customers or the ledger.
 */
import { useState } from "react";
import { ArchiveRestore, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { arStoreExport as words } from "@/i18n/ar-store-export";
import { apiError } from "./shared";

type RowError = { row: number; column: string; message: string };
type Plan = {
  newProducts: number;
  newVariants: number;
  skippedProducts: number;
  images: number;
  errors: RowError[];
};
type Done = { createdProducts: number; imagesAdded: number; imagesFailed: string[] };

const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in values ? String(values[name]) : whole
  );

async function send(storeSlug: string, file: File, dryRun: boolean) {
  const form = new FormData();
  form.append("file", file);
  const path = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/export/restore`;
  const response = await fetch(`${path}${dryRun ? "?dryRun=true" : ""}`, {
    method: "POST",
    credentials: "same-origin",
    body: form,
  });
  const payload = await response.json().catch(() => null);
  if (response.ok) return { payload };
  return {
    error: apiError(payload) || words.restoreError,
    plan: payload?.error?.validation as Plan,
  };
}

function PlanLine({ plan }: { plan: Plan }) {
  if (plan.errors.length)
    return (
      <div className="space-y-1 text-xs text-codiq-danger-hover" data-testid="restore-errors">
        <p className="font-bold">{words.restoreRowErrors}</p>
        {plan.errors.slice(0, 10).map((error) => (
          <p key={`${error.row}-${error.column}`}>
            {error.row} · {error.column}: {error.message}
          </p>
        ))}
      </div>
    );
  if (!plan.newProducts && !plan.images)
    return (
      <p className="text-xs text-codiq-text-muted" data-testid="restore-nothing">
        {words.restoreNothing}
      </p>
    );
  return (
    <p className="text-xs text-codiq-text" data-testid="restore-plan">
      {fill(words.restorePlan, {
        products: plan.newProducts,
        variants: plan.newVariants,
        images: plan.images,
        skipped: plan.skippedProducts,
      })}
    </p>
  );
}

function DoneLine({ done }: { done: Done }) {
  return (
    <div className="space-y-1 text-xs" data-testid="restore-done">
      <p className="font-bold text-codiq-success">
        {fill(words.restoreDone, { products: done.createdProducts, images: done.imagesAdded })}
      </p>
      {done.imagesFailed.length ? (
        <p className="text-codiq-danger-hover">
          {fill(words.restoreFailedImages, { skus: done.imagesFailed.join(words.listSeparator) })}
        </p>
      ) : null}
    </div>
  );
}

function useRestore(storeSlug: string) {
  const [file, setFile] = useState<File | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function run(dryRun: boolean) {
    if (!file) return;
    setBusy(true);
    setFailure(null);
    const answer = await send(storeSlug, file, dryRun).catch(() => ({
      error: words.restoreError,
      plan: undefined,
    }));
    setBusy(false);
    if ("error" in answer) {
      setFailure(answer.error ?? words.restoreError);
      if (answer.plan) setPlan(answer.plan);
      return;
    }
    if (dryRun) setPlan(answer.payload as Plan);
    else {
      setDone(answer.payload as Done);
      setPlan(null);
      setFile(null);
    }
  }
  function pick(next: File | null) {
    setFile(next);
    setPlan(null);
    setDone(null);
  }
  return { file, plan, done, failure, busy, run, pick };
}

export function FullRestorePanel({ storeSlug }: { storeSlug: string }) {
  const { file, plan, done, failure, busy, run, pick } = useRestore(storeSlug);
  const ready = plan && !plan.errors.length && (plan.newProducts > 0 || plan.images > 0);
  return (
    <div className="mt-6 space-y-3 border-t border-codiq-border pt-5" data-testid="store-restore">
      <h3 className="flex items-center gap-2 text-sm font-bold text-codiq-text">
        <ArchiveRestore className="h-4 w-4 text-codiq-accent" aria-hidden />
        {words.restoreTitle}
      </h3>
      <p className="text-xs leading-6 text-codiq-text-muted">{words.restoreBody}</p>
      <label className="block text-xs font-bold text-codiq-text-secondary">
        {words.restoreFile}
        <input
          type="file"
          accept=".zip,application/zip"
          data-testid="restore-file"
          onChange={(event) => pick(event.target.files?.[0] ?? null)}
          className="mt-1 block w-full text-xs"
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!file || busy}
          data-testid="restore-preview"
          onClick={() => void run(true)}
        >
          {busy ? <LoaderCircle className="ml-1 h-3.5 w-3.5 animate-spin" /> : null}
          {busy ? words.restoreBusy : words.restorePreview}
        </Button>
        {ready ? (
          <Button
            type="button"
            size="sm"
            disabled={busy}
            data-testid="restore-run"
            onClick={() => void run(false)}
          >
            {words.restoreRun}
          </Button>
        ) : null}
      </div>
      {plan ? <PlanLine plan={plan} /> : null}
      {done ? <DoneLine done={done} /> : null}
      {failure ? <p className="text-xs text-codiq-danger-hover">{failure}</p> : null}
    </div>
  );
}
