SET lock_timeout = '5s';

-- ق-487 — the names and lines of «خدمات متجري» in the words the screens use. Only a text that is
-- still the one ق-249 wrote changes: a row the platform edited keeps its own.
-- rollback: none needed; no column changes, and the version before reads any text.

UPDATE services SET name = 'الكاشير' WHERE code = 'pos' AND name = 'نقطة البيع';

UPDATE services AS s SET description = w.now
FROM (VALUES
  ('communication', 'رسائل البريد اليوم، وواتساب حين تُفتح المرحلة 31.',
                    'رسائل البريد اليوم، وواتساب قادم.'),
  ('customer_experience', 'المراجعات، قائمة الرغبات، تتبّع الطلب، الإرجاع الذاتيّ، وإعادة الطلب.',
                          'المراجعات، المفضلة، تتبّع الطلب، الإرجاع الذاتيّ، وإعادة الطلب.')
) AS w(code, was, now)
WHERE s.code = w.code AND s.description = w.was;

UPDATE capabilities SET name = 'المفضلة' WHERE code = 'cx.wishlist' AND name = 'قائمة الرغبات';

UPDATE capabilities AS c SET description = w.now
FROM (VALUES
  ('pos.devices',            'اقتران أجهزة نقطة البيع وإدارتها.',
                             'ربط أجهزة الكاشير وإدارتها.'),
  ('pos.offline',            'طابور التذاكر حين ينقطع الاتّصال.',
                             'يحفظ الجهاز المبيعات حين ينقطع الاتّصال، ويرسلها حين يعود.'),
  ('delivery.manifest',      'ملفّ CSV للناقل بالطرود التي خرجت.',
                             'ملفّ لشركة التوصيل بالطرود التي خرجت.'),
  ('communication.whatsapp', 'إشعارات الطلب على واتساب من رقم المنصّة — المرحلة 31.',
                             'إشعارات الطلب على واتساب من رقم المنصّة.'),
  ('marketing.pixels',       'Meta وTikTok وGA4 في واجهة المتجر.',
                             'Meta وTikTok وGoogle وSnapchat في متجرك.'),
  ('data.analytics',         'مبيعات اليوم، أفضل المنتجات، قمع الحالات.',
                             'مبيعات اليوم، أفضل المنتجات، وأين وصلت الطلبات.'),
  ('data.monthly_report',    '«شهرك في CODIQ».',
                             '«شهرك في Codiq».')
) AS w(code, was, now)
WHERE c.code = w.code AND c.description = w.was;

UPDATE service_dependencies SET note = 'رسائل البريد تعمل حين يُربط مزوّد البريد.'
WHERE kind = 'external' AND target = 'mail_provider'
  AND note = 'رسائل البريد تحتاج مزوّد بريدٍ مضبوطاً (Resend أو SMTP).';
