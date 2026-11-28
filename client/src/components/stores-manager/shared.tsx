/**
 * The merchant's stores — shared. Split verbatim from StoresManager.tsx (review batch 7, ت-٣);
 * StoresManager.tsx re-exports what it always exported.
 */

export type StoreSummary = { id: string; name: string; slug: string; isActive: boolean };

type ApiErrorBody = { error?: { code?: string; message?: string } };

export const slugPattern = /^[a-z0-9](?:[a-z0-9-]{1,48}[a-z0-9])?$/;

function messageForError(body: ApiErrorBody, fallback: string) {
  if (body.error?.code === "PLAN_LIMIT_EXCEEDED")
    return body.error.message ?? "وصلت إلى حد خطة الاشتراك.";
  if (body.error?.code === "DUPLICATE_STORE_SLUG")
    return "رابط المتجر مستخدم بالفعل. اختر رابطاً مختلفاً.";
  if (body.error?.code === "INVALID_STORE_SLUG")
    return "استخدم أحرفاً إنجليزية صغيرة وأرقاماً وشرطات فقط في رابط المتجر.";
  if (body.error?.code === "INVALID_STORE_NAME")
    return "اسم المتجر يجب أن يتكون من حرفين إلى 120 حرفاً.";
  return body.error?.message ?? fallback;
}

export async function apiJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { credentials: "same-origin", ...init });
  const body = (await response.json().catch(() => ({}))) as ApiErrorBody & T;
  if (!response.ok) throw new Error(messageForError(body, "تعذر إكمال العملية الآن."));
  return body;
}

export function StatusPill({ isActive }: { isActive: boolean }) {
  return isActive ? (
    <span className="rounded-full bg-[var(--codiq-success-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--codiq-success)]">
      نشط
    </span>
  ) : (
    <span className="rounded-full bg-[var(--codiq-danger-soft)] px-2.5 py-1 text-[11px] font-bold text-[#B44B40]">
      معطّل
    </span>
  );
}
