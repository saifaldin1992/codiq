/** ق-323 — the merchant's «مفاتيح API» screen. */
export const arApiKeys = {
  "apiKeys.title": "مفاتيح API",
  "apiKeys.intro":
    "اربط متجرك ببرامجك: المخزن، أو المحاسبة، أو موقع آخر. المفتاح يقرأ ويكتب المنتجات والتصنيفات والمخزون والطلبات، ويقرأ الزبائن — ولا يصل إلى الإعدادات ولا الفريق ولا المال ولا الرسائل.",
  "apiKeys.usage": "أرسله في كلّ طلب هكذا:",
  "apiKeys.name": "اسم المفتاح (لتعرف ما يستعمله)",
  "apiKeys.create": "أنشئ مفتاحاً",
  "apiKeys.empty": "لا مفاتيح بعد.",
  "apiKeys.created": "أُنشئ",
  "apiKeys.lastUsed": "آخر استعمال",
  "apiKeys.never": "لم يُستعمل",
  "apiKeys.revoked": "ملغى",
  "apiKeys.revoke": "ألغِ",
  "apiKeys.revokeAsk": "إلغاء المفتاح «{name}»؟ يتوقّف كلّ ما يستعمله فوراً، ولا رجعة.",
  "apiKeys.revokedNow": "أُلغي المفتاح.",
  "apiKeys.failed": "تعذّر إتمام العملية.",
} as const;

/** A secret shown once (API key, webhook signing secret). */
export const arSecretOnce = {
  "secretOnce.title": "انسخه الآن",
  "secretOnce.warning": "احفظه في مكان آمن — لن نعرضه مرّة أخرى.",
  "secretOnce.copy": "انسخ",
  "secretOnce.copied": "نُسخ.",
} as const;
