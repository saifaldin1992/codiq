import { AlertCircle, PackageOpen, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useStorefront } from "@/components/StorefrontProvider";
import { LoadingSkeleton } from "@/components/ui/skeleton";
import { Card } from "@/components/ui/card";
import { t } from "@/i18n";

export function LoadingState({ label = t("loading.generic") }: { label?: string }) {
  return (
    <LoadingSkeleton
      label={label}
      shape="cards"
      className="min-h-48 rounded-[26px] border border-[var(--storefront-border,var(--codiq-border))] bg-[var(--storefront-surface,#fff)] p-7"
    />
  );
}
export function EmptyState({
  title,
  detail,
  action,
}: {
  title: string;
  detail: string;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <section className="rounded-[26px] border border-dashed border-[var(--storefront-border,var(--codiq-border))] bg-[var(--storefront-surface,#fff)] p-9 text-center">
      <PackageOpen className="mx-auto h-8 w-8 text-[var(--storefront-muted,var(--codiq-text-muted))]" />
      <h2 className="mt-4 font-black text-[var(--storefront-text,var(--codiq-text))]">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-7 text-[var(--storefront-muted,var(--codiq-text-muted))]">
        {detail}
      </p>
      {action ? (
        <Button
          type="button"
          variant="outline"
          className="mt-5 rounded-xl"
          onClick={action.onClick}
        >
          <RefreshCw className="ml-2 h-4 w-4" />
          {action.label}
        </Button>
      ) : null}
    </section>
  );
}
export function ErrorState({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <Card
      as="section"
      look="lg line"
      role="alert"
      className="border-codiq-danger-border text-codiq-danger-hover"
    >
      <div className="flex gap-3">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
        <div>
          <p className="font-bold">تعذر إتمام العملية</p>
          <p className="mt-1 text-sm leading-6">{message}</p>
          {retry ? (
            <Button
              type="button"
              variant="outline"
              className="mt-4 border-codiq-danger-border bg-codiq-surface text-codiq-danger-hover"
              onClick={retry}
            >
              إعادة المحاولة
            </Button>
          ) : null}
        </div>
      </div>
    </Card>
  );
}

/** ق-380 — a page that needs the store's config: waiting for it, or saying it did not arrive. */
export function StoreFaceWait({ label }: { label: string }) {
  const { loading, faceProblem, retryFace } = useStorefront();
  if (faceProblem && !loading)
    return <ErrorState message={t("storefront.loadFailed")} retry={retryFace} />;
  return <LoadingState label={label} />;
}
