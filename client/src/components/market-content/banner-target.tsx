/**
 * ق-513 — where a banner leads, chosen and not typed: a product or a store by searching its name,
 * a category, a collection, a mall or a section from its list. Only a search is written.
 */
import { SelectField, TextField } from "@/components/ui/field";
import { NotRead } from "@/components/ui/not-read";
import { usePanelRead } from "@/hooks/usePanelRead";
import { t } from "@/i18n";
import { SECTION_TITLES } from "@/market/market-links";
import { ProductPicker, StorePicker } from "./finders";
import type { Report } from "./kit";

type Chosen = { linkTarget: string; linkName: string };
type Props = Chosen & {
  linkKind: string;
  report: Report;
  onChange: (chosen: Chosen) => void;
};
type ListRow = { slug: string; name?: string; nameAr?: string; title?: string };

const LISTS: Record<string, { url: string; key: string }> = {
  category: { url: "/api/platform/market/categories", key: "categories" },
  collection: { url: "/api/platform/market/collections", key: "collections" },
  mall: { url: "/api/platform/market/malls", key: "malls" },
};

export function BannerTarget(props: Props) {
  const { linkKind, linkTarget, linkName, report, onChange } = props;
  if (linkKind === "none") return null;
  if (LISTS[linkKind]) return <FromList key={linkKind} {...props} list={LISTS[linkKind]} />;
  if (linkKind === "section") return <Choice {...props} options={Object.entries(SECTION_TITLES)} />;
  if (linkKind === "search")
    return (
      <TextField
        value={linkTarget}
        onChange={(event) => onChange({ linkTarget: event.target.value, linkName: "" })}
        placeholder={t("marketContent.targetWord")}
        maxLength={120}
        data-testid="banner-link-target"
      />
    );
  return (
    <div className="space-y-2">
      {linkTarget ? (
        <p className="text-sm font-bold text-codiq-text" data-testid="banner-link-chosen">
          {linkName || t("marketContent.targetGone")}
        </p>
      ) : null}
      {linkKind === "product" ? (
        <ProductPicker
          report={report}
          placeholder={t("marketContent.findProduct")}
          testPrefix="banner"
          onPick={(one) => onChange({ linkTarget: one.id, linkName: one.name })}
        />
      ) : (
        <StorePicker
          report={report}
          placeholder={t("marketContent.findStore")}
          testPrefix="banner"
          onPick={(one) => onChange({ linkTarget: one.slug, linkName: one.name })}
        />
      )}
    </div>
  );
}

function FromList({ list, ...props }: Props & { list: { url: string; key: string } }) {
  const read = usePanelRead<ListRow[]>(list.url, list.key);
  if (read.unread) return <NotRead why={read.unread} onRetry={() => void read.reload()} />;
  const options = (read.view ?? []).map((row): [string, string] => [
    row.slug,
    row.name ?? row.nameAr ?? row.title ?? row.slug,
  ]);
  return <Choice {...props} options={options} />;
}

function Choice({ linkTarget, onChange, options }: Props & { options: [string, string][] }) {
  const missing = linkTarget && !options.some(([value]) => value === linkTarget);
  return (
    <SelectField
      aria-label={t("marketContent.target")}
      value={linkTarget}
      onChange={(event) => {
        const { value } = event.target;
        const name = options.find(([slug]) => slug === value)?.[1] ?? "";
        onChange({ linkTarget: value, linkName: name });
      }}
      data-testid="banner-link-target"
    >
      <option value="">{t("marketContent.choose")}</option>
      {missing ? <option value={linkTarget}>{t("marketContent.targetGone")}</option> : null}
      {options.map(([value, name]) => (
        <option key={value} value={value}>
          {name}
        </option>
      ))}
    </SelectField>
  );
}
