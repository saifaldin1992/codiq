/**
 * Ideas study ح-6 — «استعادة من نسخة»: the owner uploads the ZIP the full copy gave him, sees what
 * it would add (the server's dry run), and only then restores. Restore only adds what the store
 * is missing — products with their details and pictures, categories, coupons, collections and
 * bundles (ق-321، ق-429، ق-454) — sets the store's settings and delivery rates back to the copy's,
 * and never writes orders, customers or the ledger.
 */
import { useState } from "react";
import { ArchiveRestore, LoaderCircle } from "lucide-react";
import { FileField } from "@/components/ui/file-field";
import { Button } from "@/components/ui/button";
import { arStoreExport as words } from "@/i18n/ar-store-export";
import { Notice } from "@/components/ui/notice";
import { apiError } from "./shared";
import { exchange } from "@/lib/net";

type RowError = { row: number; column: string; message: string };
type Extras = {
  codesProducts?: string[];
  detailsRefused?: string[];
  brandsLeftOut?: string[];
  couponsFailed?: string[];
  collectionsFailed?: string[];
  bundlesFailed?: string[];
  settings?: string[];
  settingsRefused?: string[];
};
type Plan = Extras & {
  newProducts: number;
  newVariants: number;
  skippedProducts: number;
  images: number;
  newCategories?: number;
  newCoupons?: number;
  newCollections?: number;
  newBundles?: number;
  errors: RowError[];
};
type Done = Extras & {
  createdProducts: number;
  imagesAdded: number;
  imagesFailed: string[];
  createdCategories?: number;
  createdCoupons?: number;
  createdCollections?: number;
  createdBundles?: number;
};

const SETTING_NAMES: Record<string, string> = {
  storefront: words.settingStorefront,
  orders: words.settingOrders,
  invoice: words.settingInvoice,
  loyalty: words.settingLoyalty,
  delivery: words.settingDelivery,
};
const settingNames = (list: string[] = []) =>
  list.map((name) => SETTING_NAMES[name] ?? name).join(words.listSeparator);
const hasWork = (plan: Plan) =>
  [
    plan.newProducts,
    plan.images,
    plan.newCategories,
    plan.newCoupons,
    plan.newCollections,
    plan.newBundles,
    plan.settings?.length,
  ].some(Boolean);

/** What does not come back as it was, a sentence for each kind, with the names. */
function refusals(extras: Extras) {
  const sentence = (text: string, names: string[] = []) =>
    names.length ? [fill(text, { names: names.join(words.listSeparator) })] : [];
  return [
    ...sentence(words.restoreDetailsRefused, extras.detailsRefused),
    ...sentence(words.restoreBrandsLeftOut, extras.brandsLeftOut),
    ...sentence(
      words.restoreSettingsRefused,
      extras.settingsRefused?.map((name) => settingNames([name]))
    ),
    ...sentence(words.restoreFailedCoupons, extras.couponsFailed),
    ...sentence(words.restoreFailedCollections, extras.collectionsFailed),
    ...sentence(words.restoreFailedBundles, extras.bundlesFailed),
  ];
}

/** ق-321: what restore does besides products — the counts, and the settings it sets or refuses. */
function ExtrasLines({
  extras,
  counts,
  settingsText,
}: {
  extras: Extras;
  counts: string;
  settingsText: string;
}) {
  return (
    <>
      <p>{counts}</p>
      {extras.settings?.length ? (
        <p>{fill(settingsText, { settings: settingNames(extras.settings) })}</p>
      ) : null}
      {extras.codesProducts?.length ? (
        <p className="font-bold" data-testid="restore-codes">
          {fill(words.restoreCodesProducts, {
            names: extras.codesProducts.join(words.listSeparator),
          })}
        </p>
      ) : null}
      {refusals(extras).map((sentence) => (
        <p key={sentence} className="text-codiq-danger-hover">
          {sentence}
        </p>
      ))}
    </>
  );
}

const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in values ? String(values[name]) : whole
  );

type Answered = (Plan | Done) & { error?: { validation?: Plan } };

async function send(storeSlug: string, file: File, dryRun: boolean) {
  const form = new FormData();
  form.append("file", file);
  const path = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/export/restore`;
  const url = `${path}${dryRun ? "?dryRun=true" : ""}`;
  const { ok, payload } = await exchange<Answered | null>(url, { method: "POST", body: form });
  if (ok) return { payload };
  return {
    error: apiError(payload) || words.restoreError,
    plan: payload?.error?.validation,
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
  if (!hasWork(plan))
    return (
      <p className="text-xs text-codiq-text-muted" data-testid="restore-nothing">
        {words.restoreNothing}
      </p>
    );
  return (
    <div className="space-y-1 text-xs text-codiq-text" data-testid="restore-plan">
      <p>
        {fill(words.restorePlan, {
          products: plan.newProducts,
          variants: plan.newVariants,
          images: plan.images,
          skipped: plan.skippedProducts,
        })}
      </p>
      <ExtrasLines
        extras={plan}
        counts={fill(words.restoreExtras, {
          categories: plan.newCategories ?? 0,
          coupons: plan.newCoupons ?? 0,
          collections: plan.newCollections ?? 0,
          bundles: plan.newBundles ?? 0,
        })}
        settingsText={words.restoreSettings}
      />
    </div>
  );
}

function DoneLine({ done }: { done: Done }) {
  return (
    <div className="space-y-1 text-xs" data-testid="restore-done">
      <p className="font-bold text-codiq-success">
        {fill(words.restoreDone, { products: done.createdProducts, images: done.imagesAdded })}
      </p>
      <ExtrasLines
        extras={done}
        counts={fill(words.restoreDoneExtras, {
          categories: done.createdCategories ?? 0,
          coupons: done.createdCoupons ?? 0,
          collections: done.createdCollections ?? 0,
          bundles: done.createdBundles ?? 0,
        })}
        settingsText={words.restoreDoneSettings}
      />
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
    const answer = await send(storeSlug, file, dryRun).catch((error: Error) => ({
      error: error.message, // the connection's own sentence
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
  const ready = plan && !plan.errors.length && hasWork(plan);
  return (
    <div className="mt-6 space-y-3 border-t border-codiq-border pt-5" data-testid="store-restore">
      <h3 className="flex items-center gap-2 text-sm font-bold text-codiq-text">
        <ArchiveRestore className="h-4 w-4 text-codiq-accent" aria-hidden />
        {words.restoreTitle}
      </h3>
      <p className="text-xs leading-6 text-codiq-text-muted">{words.restoreBody}</p>
      <label className="block text-xs font-bold text-codiq-text-secondary">
        {words.restoreFile}
        <FileField
          accept=".zip,application/zip"
          data-testid="restore-file"
          onChange={(event) => pick(event.target.files?.[0] ?? null)}
          className="mt-1"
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
      <Notice tone="danger" size="sm">
        {failure}
      </Notice>
    </div>
  );
}
