/** ق-538 — the platform's answer to the paper a merchant sent for one of the store's brands. */
export const AGENCY_EVENT = "brand.agency_answered";

export function agencyMessage(
  storeName: string,
  payload: Record<string, unknown>,
  linkLine: (prefix: string, path: unknown) => string
) {
  const brand = `«${String(payload.brandName ?? "")}»`;
  const brands = linkLine("شاشة العلامات التجاريّة:", payload.settingsPath);
  if (payload.decision === "approve")
    return {
      subject: `ظهرت شارة «وكيل معتمد» لعلامة ${brand}`,
      body:
        `راجعنا ورقة وكالة ${brand} وقبلناها. تظهر الشارة الآن على منتجات هذه العلامة في ` +
        `${storeName}، حتى ${String(payload.endsOn)}، وهو آخر يوم في الورقة.` +
        `\n\nأرسل الورقة الجديدة قبل ذلك اليوم لتبقى الشارة.` +
        brands,
    };
  const refused = payload.decision === "reject";
  return {
    subject: refused ? `لم تُقبل ورقة وكالة ${brand}` : `سُحبت شارة «وكيل معتمد» عن ${brand}`,
    body:
      (refused
        ? `راجعنا ورقة وكالة ${brand} في ${storeName}، ولم نقبلها.`
        : `لم تعد شارة «وكيل معتمد» تظهر على منتجات ${brand} في ${storeName}.`) +
      `\n\nالسبب: ${String(payload.note ?? "")}` +
      `\n\nتستطيع إرسال ورقة أخرى من الشاشة نفسها.` +
      brands,
  };
}
