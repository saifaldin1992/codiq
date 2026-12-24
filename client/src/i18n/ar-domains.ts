/** ق-334 — the merchant's «نطاقك الخاصّ» screen. */
export const arDomains = {
  "domains.intro":
    "اجعل متجرك يفتح على دومينك، مثل shop.example.com. تضيف سجلّين عند مزوّد الدومين، ونتأكّد منهما ونجعل الاتصال آمناً بأنفسنا.",
  "domains.notConfigured": "ربط الدومينات غير مفعّل على المنصّة بعد.",
  "domains.hostname": "الدومين",
  "domains.connect": "اربط الدومين",
  "domains.subdomainHint":
    "نوصي بدومين يبدأ بكلمة، مثل shop.example.com. الدومين وحده بلا كلمة قبله لا يقبله أغلب المزوّدين.",
  "domains.records": "أضف هذين السجلّين عند مزوّد دومينك:",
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
  "domains.keep": "أبقِ السجلّين عند مزوّد دومينك ما دام الدومين يعمل.",
  "domains.remove": "احذف الدومين",
  "domains.removeAsk": "فكّ {hostname} عن متجرك؟ سيعود متجرك إلى عنوانه على المنصّة فقط.",
  "domains.removed": "فُكّ الدومين.",
  "domains.failed": "تعذّر تحميل الدومين.",
} as const;
