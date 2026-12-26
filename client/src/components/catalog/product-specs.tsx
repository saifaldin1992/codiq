/**
 * ق-531 — the spec boxes ready for the product's kind. The kind comes from its category, and
 * another is picked from the list; only the filled boxes are kept, in this order.
 */
import { type Spec, kindOfNames, SPEC_KINDS, specKind } from "@shared/merchant/spec-kinds";
import { Card } from "@/components/ui/card";
import { SelectField } from "@/components/ui/field";
import { t } from "@/i18n";
import { type Category, Input } from "./shared";

type SpecForm = { categoryId: string; specKind: string; specs: Record<string, string> };

/** The category's name, then the names above it. */
function namesOf(categoryId: string, categories: Category[]) {
  const names: string[] = [];
  let at = categories.find(({ id }) => id === categoryId);
  while (at && names.length < 4) {
    names.push(at.name);
    const above = at.parentCategoryId;
    at = categories.find(({ id }) => id === above);
  }
  return names;
}

const kindFor = (form: SpecForm, categories: Category[]) =>
  form.specKind ? specKind(form.specKind) : kindOfNames(namesOf(form.categoryId, categories));

/** `own`: specs the product has under other names; they stay, after the ready ones. */
export function boxesFor(form: SpecForm, categories: Category[], own: Spec[] = []) {
  const { boxes } = kindFor(form, categories);
  return [...boxes, ...own.map(({ name }) => name).filter((name) => !boxes.includes(name))];
}

export function SpecBoxes(props: {
  form: SpecForm;
  set: (change: Partial<SpecForm>) => void;
  categories: Category[];
  own?: Spec[];
}) {
  const { form, set, categories, own } = props;
  const kind = kindFor(form, categories);
  return (
    <>
      <div>
        <h2 className="font-bold text-codiq-text">{t("specs.title", { kind: kind.name })}</h2>
        <p className="mt-1 text-xs leading-6 text-codiq-text-muted">{t("specs.hint")}</p>
      </div>
      <label className="block text-xs font-bold text-codiq-text-secondary">
        <span className="mb-1.5 block">{t("specs.kind")}</span>
        <SelectField
          value={kind.key}
          data-testid="spec-kind"
          onChange={(event) => set({ specKind: event.target.value })}
        >
          {SPEC_KINDS.map(({ key, name }) => (
            <option key={key} value={key}>
              {name}
            </option>
          ))}
        </SelectField>
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        {boxesFor(form, categories, own).map((name) => (
          <Input
            key={name}
            label={name}
            maxLength={120}
            data-testid="spec-box"
            value={form.specs[name] ?? ""}
            onChange={(event) => set({ specs: { ...form.specs, [name]: event.target.value } })}
          />
        ))}
      </div>
    </>
  );
}

export function SpecsCard(props: Parameters<typeof SpecBoxes>[0]) {
  return (
    <Card className="space-y-4" data-testid="product-specs">
      <SpecBoxes {...props} />
    </Card>
  );
}
