/**
 * The database's own CHECK rules (23514) that a person can meet, each with the sentence he reads.
 * Every other one is a broken invariant (`deleted ⇒ inactive`, `purge_block_requires_deleted`)
 * and stays a 500 on purpose, so the match is on the rule's own name or text.
 */
interface Refusal {
  status: number;
  error: { code: string; message: string };
  mapped: true;
}

const refusal = (code: string, message: string): Refusal => ({
  status: 422,
  error: { code, message },
  mapped: true,
});

/**
 * PG-2: the category tree is guarded in TWO layers — the service walks it in TypeScript, and
 * `codiq_guard_category_cycle` re-checks it in SQL under a per-store advisory lock, which is what
 * makes the check race-free. The trigger is the authority, so its answer is the 422 the service
 * already speaks in Arabic.
 */
function categoryRefusal(message: string): Refusal | null {
  if (message.includes("would exceed"))
    return refusal("CATEGORY_DEPTH_EXCEEDED", "الحد الأقصى لعمق شجرة التصنيفات هو 3 مستويات.");
  if (message.includes("cycle") || message.includes("parent chain"))
    return refusal(
      "INVALID_CATEGORY_PARENT",
      "التصنيف الأب المحدد غير صالح — لا يمكن أن يكون التصنيف تحت أحد تصنيفاته الفرعية."
    );
  return null;
}

export function checkRefusal(message: string): Refusal | null {
  // ق-478: whichever door the price came through — the product, its option, a file.
  if (message.includes("products_compare_at_above_price"))
    return refusal(
      "PRICE_ABOVE_COMPARE_AT",
      "السعر الجديد يجب أن يبقى أقل من «السعر قبل الخصم». ارفع السعر قبل الخصم أو امسحه، ثم غيّر السعر."
    );
  // ق-559: turned on by a door that does not count it against the plan.
  if (message.includes("plan_hidden_stays_off"))
    return refusal(
      "PLAN_HIDDEN",
      "هذا مخفي لأن باقتك لا تتسع له. رقِّ باقتك ليعود، أو احذف غيره وأظهره من صفحته."
    );
  return message.includes("product_categories") ? categoryRefusal(message) : null;
}
