/**
 * ق-483 — a product's page without its product: a link to one that is not sold here any more says
 * so and offers the rest of the store; an answer that did not arrive offers another try.
 */
import { useLocation } from "wouter";
import { EmptyState, ErrorState } from "@/components/StorefrontStates";
import { t } from "@/i18n";
import { errorMessage, StorefrontApiError } from "@/lib/storefront-api";

export function ProductNotShown(props: { slug: string; error: unknown; retry: () => void }) {
  const [, navigate] = useLocation();
  if (!(props.error instanceof StorefrontApiError) || props.error.status !== 404)
    return <ErrorState message={errorMessage(props.error)} retry={props.retry} />;
  return (
    <EmptyState
      title={t("storefront.product.goneTitle")}
      detail={t("storefront.product.goneDetail")}
      action={{
        label: t("storefront.product.others"),
        onClick: () => navigate(`/store/${props.slug}/products`),
      }}
    />
  );
}
