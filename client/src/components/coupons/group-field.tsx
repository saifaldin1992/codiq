/**
 * Ideas study ت-2 — which customers a coupon is for: everyone, or one customer group of the
 * store. The groups load here; with none (or for a staff member who may not see customers) the
 * field stays hidden and the draft's choice is sent untouched.
 */
import { useEffect, useState } from "react";
import { t } from "@/i18n";
import { type GroupTag, fetchCustomerGroups } from "@/lib/customer-groups";
import { Field } from "./shared";
import { SelectField } from "@/components/ui/field";

export function CouponGroupField({
  storeSlug,
  value,
  onChange,
}: {
  storeSlug: string;
  value: string;
  onChange: (groupId: string) => void;
}) {
  const [groups, setGroups] = useState<GroupTag[]>([]);
  useEffect(() => {
    let live = true;
    fetchCustomerGroups(storeSlug)
      .then((rows) => live && setGroups(rows))
      .catch(() => live && setGroups([]));
    return () => {
      live = false;
    };
  }, [storeSlug]);
  if (!groups.length) return null;
  return (
    <Field label={t("coupon.form.group")}>
      <SelectField
        data-testid="coupon-group"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">{t("coupon.form.groupEveryone")}</option>
        {groups.map((group) => (
          <option key={group.id} value={group.id}>
            {group.name}
          </option>
        ))}
      </SelectField>
    </Field>
  );
}
