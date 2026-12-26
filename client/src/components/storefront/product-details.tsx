/**
 * The product page's «تفاصيل المنتج»: the description (ideas study ك-6: its line markup drawn as
 * headings, lists and bold), the merchant's attribute groups (ق-199), and the chosen variant's
 * options. Moved out of StorefrontProductPage (oversized) when the description became rich.
 */
import { t } from "@/i18n";
import { RichDescription } from "@/components/rich/description";

type AttributeGroup = { group: string; rows: Array<{ key: string; value: string }> };

export function ProductDetails({
  description,
  attributes,
  specs,
  optionRows,
  optionTitle,
}: {
  description: string | null;
  attributes: AttributeGroup[];
  /** ق-531: the ready boxes the merchant filled, first and in their order. */
  specs: { name: string; value: string }[];
  optionRows: Array<[string, unknown]>;
  optionTitle?: string;
}) {
  const rows = specs.map(({ name, value }) => ({ key: name, value }));
  const groups = rows.length
    ? [{ group: t("storefront.details.specs"), rows }, ...attributes]
    : attributes;
  return (
    <section
      className="rounded-[26px] border border-[var(--storefront-border)] bg-[var(--storefront-surface)] p-5 sm:p-7"
      aria-labelledby="details-heading"
      data-testid="product-details"
    >
      <h2 id="details-heading" className="text-lg font-black text-[var(--storefront-text)]">
        {t("storefront.details")}
      </h2>
      <RichDescription
        text={description || t("storefront.details.none")}
        className="mt-3 text-sm leading-8 text-[var(--storefront-muted)]"
      />
      {groups.length || optionRows.length ? (
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {groups.map((group) => (
            <dl key={group.group} className="rounded-2xl bg-[var(--storefront-canvas)] p-4">
              <dt className="text-sm font-black text-[var(--storefront-text)]">{group.group}</dt>
              {group.rows.map((row) => (
                <div key={row.key} className="mt-2 flex justify-between gap-3 text-sm">
                  <span className="text-[var(--storefront-muted)]">{row.key}</span>
                  <dd className="font-semibold text-[var(--storefront-text)]">{row.value}</dd>
                </div>
              ))}
            </dl>
          ))}
          {optionRows.length ? (
            <dl className="rounded-2xl bg-[var(--storefront-canvas)] p-4">
              <dt className="text-sm font-black text-[var(--storefront-text)]">
                {optionTitle ?? t("storefront.details.specs")}
              </dt>
              {optionRows.map(([key, value]) => (
                <div key={key} className="mt-2 flex justify-between gap-3 text-sm">
                  <span className="text-[var(--storefront-muted)]">{key}</span>
                  <dd className="font-semibold text-[var(--storefront-text)]">{String(value)}</dd>
                </div>
              ))}
            </dl>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
