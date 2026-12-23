/** ق-334 — the merchant's «نطاقك الخاصّ» screen. */
export const arDomains = {
  "domains.title": "نطاقك الخاصّ",
  "domains.intro":
    "اجعل متجرك يفتح على نطاقك، مثل shop.example.com. تضيف سجلّين عند مزوّد النطاق، ونتحقّق منهما ونصدر شهادة الأمان بأنفسنا.",
  "domains.notConfigured": "ربط النطاقات غير مفعّل على المنصّة بعد.",
  "domains.hostname": "النطاق",
  "domains.connect": "اربط النطاق",
  "domains.subdomainHint":
    "نوصي بنطاق فرعي مثل shop أو www؛ النطاق الرئيسي وحده لا يقبل CNAME عند أغلب المزوّدين.",
  "domains.records": "أضف هذين السجلّين عند مزوّد نطاقك:",
  "domains.type": "النوع",
  "domains.name": "الاسم",
  "domains.value": "القيمة",
  "domains.copy": "انسخ",
  "domains.copied": "نُسخ.",
  "domains.status.pending_dns": "ننتظر السجلّات",
  "domains.status.pending_tls": "ننتظر شهادة الأمان",
  "domains.status.active": "يعمل",
  "domains.status.failed": "توقّف",
  "domains.check": "تحقّق الآن",
  "domains.auto": "نتحقّق تلقائياً كلّ نصف ساعة.",
  "domains.live": "متجرك يفتح الآن على {hostname}.",
  "domains.keep": "أبقِ السجلّين عند مزوّد نطاقك ما دام النطاق يعمل.",
  "domains.remove": "احذف النطاق",
  "domains.removeAsk": "فكّ {hostname} عن متجرك؟ سيعود متجرك إلى عنوانه على المنصّة فقط.",
  "domains.removed": "فُكّ النطاق.",
  "domains.failed": "تعذّر تحميل النطاق.",
} as const;
