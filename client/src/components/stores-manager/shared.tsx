/**
 * The merchant's stores — shared. Split verbatim from StoresManager.tsx (review batch 7, ت-٣);
 * StoresManager.tsx re-exports what it always exported.
 */

import { Badge } from "@/components/ui/badge";
import { t } from "@/i18n";
import { dashboardApi, type DashboardApiError } from "@/lib/dashboard-api";
export type StoreSummary = { id: string; name: string; slug: string; isActive: boolean };

/** ق-346: 3 to 50 characters — the server's own pattern (ق-364). */
import { STORE_SLUG_PATTERN as slugPattern } from "@shared/stores/slug";
const SLUG_HINT = "رابط المتجر من 3 إلى 50 حرفاً: أحرف إنجليزية صغيرة وأرقام وشرطات في الوسط.";

/** What the form's own field asks for, in place of the server's shorter sentence. */
const FIELD_WORDS: Record<string, string> = {
  DUPLICATE_STORE_SLUG: "رابط المتجر مستخدم بالفعل. اختر رابطاً مختلفاً.",
  INVALID_STORE_SLUG: SLUG_HINT,
  INVALID_STORE_NAME: "اسم المتجر يجب أن يتكون من حرفين إلى 120 حرفاً.",
};

export const apiJson = <T,>(path: string, init?: RequestInit): Promise<T> =>
  dashboardApi<T>(path, init).catch((error: DashboardApiError) => {
    throw new Error(FIELD_WORDS[error.code] ?? error.message);
  });

type CreatedStore = { redirectTo: string; store: StoreSummary };

/** Checks what was typed, then creates the store; what it throws is what the form shows. */
export async function createStore(typedName: string, slug: string): Promise<CreatedStore> {
  const name = typedName.trim();
  if (name.length < 2) throw new Error(t("stores.nameTooShort"));
  if (!slugPattern.test(slug)) throw new Error(SLUG_HINT);
  const body = JSON.stringify({ name, slug });
  return apiJson<CreatedStore>("/api/merchant/stores", { method: "POST", body });
}

export function StatusPill({ isActive }: { isActive: boolean }) {
  return isActive ? <Badge tone="success">نشط</Badge> : <Badge tone="danger">معطّل</Badge>;
}
