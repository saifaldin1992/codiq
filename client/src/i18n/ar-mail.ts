/**
 * ق-165, ق-427 — the words of a message's journey: what it was about, and why it is late or never
 * arrived. Read by the store's notification log and the owner's «رسائل لم تصل»; imported by them
 * directly, so the entry bundle does not carry it. `pnpm outcome:vocabulary` holds every reason the
 * worker writes to a line in `arMailReasons`.
 */
export const arMailEvents: Record<string, string> = {
  "order.created": "طلب جديد",
  "order.status_changed": "تغيير حالة طلب",
  "order.courier_dispatched": "مندوبك في الطريق",
  "order.digital_delivered": "مشتريات رقميّة جاهزة",
  "order.codes_owed": "طلب مدفوع تنقصه رموز",
  low_stock: "مخزون منخفض",
  "cart.abandoned": "استرداد سلة متروكة",
  "stock.back_in_stock": "منتج عاد للتوفّر",
  "message.unread": "رسالة لم تُقرأ",
  "platform_message.unread": "رسالة من فريق كودك",
  "platform_message.received": "رسالة من متجر إلى المنصّة",
  "merchant.daily_digest": "الملخّص اليوميّ",
  "staff.invited": "دعوة موظّف",
  "merchant_team.invited": "دعوة إلى الفريق الإداريّ",
  "auth.password_reset": "استعادة كلمة المرور",
  "customer.email_code": "رمز دخول زبون إلى متجر",
  "account.email_change": "تغيير بريد الدخول",
  "account.security_notice": "تنبيه حماية الحساب",
  "account.registration_accepted": "قُبل تسجيل تاجر",
  "account.registration_refused": "لم يُقبل تسجيل تاجر",
  "platform.natural_use_passed": "تاجر تجاوز الاستعمال الطبيعي",
  "platform.market_ready": "السوق جاهز للفتح",
  "identity.waiting": "وثائق متاجر تنتظر المالك",
  "shopper.email_confirm": "تأكيد بريد متسوّق",
  "trial.ending": "التجربة تنتهي",
  "subscription.past_due": "اشتراك مستحقّ",
  "subscription.suspended": "اشتراك متوقّف",
  "subscription.renewal_terms": "سعر التجديد القادم",
  "subscription.orders_near": "طلبات الشهر قاربت الحد",
  "subscription.orders_reached": "طلبات الشهر وصلت الحد",
  "subscription.sales_near": "بقيت للكاشير 20 بيعة هذا الشهر",
  "subscription.sales_last": "بقيت للكاشير 5 بيعات هذا الشهر",
  "subscription.features_stopping": "ميزات تتوقف مع باقة أصغر",
  "subscription.plan_fit": "ما يبقى ظاهراً مع باقة أصغر",
  "subscription.store_idle": "متجر مجاني لا يدخله أحد، يختفي بعد أسبوع",
  "brand.agency_answered": "جواب ورقة وكالة",
  "store.domain_failing": "سجلّ دومين ناقص",
  "store.domain_released": "انفصل دومين متجر",
  "store.webhook_stopped": "توقف رابط إشعار لأن نظام المتجر لا يجيب",
  "maintenance.scheduled": "صيانة مجدولة",
  "maintenance.ended": "انتهت الصيانة",
  "maintenance.cancelled": "أُلغيت الصيانة",
};

/** `{value}` is what the worker wrote after the colon: a cap, or the provider's own code. */
export const arMailReasons: Record<string, string> = {
  daily_cap_deferred: "بلغ المتجر سقفه اليومي للرسائل ({value}) — تُرسل غدًا.",
  store_daily_cap_deferred: "بلغ المتجر سقفه اليومي للرسائل ({value}) — تُرسل غدًا.",
  recipient_daily_cap_deferred: "بلغ هذا المستلم سقفه اليومي ({value}) — تُرسل غدًا.",
  quota_deferred: "بقيّة رسائل اليوم محفوظة لما لا ينتظر، كرموز الدخول — تُرسل غدًا.",
  // ق-207: the marketing channel's per-recipient ceiling is terminal, not a deferral.
  recipient_daily_cap:
    "بلغ هذا العنوان سقف الرسائل التسويقية اليومي ({value}) على المنصة — لم تُرسل.",
  recipient_unsubscribed: "المستلم ألغى اشتراكه في الرسائل التسويقية.",
  marketing_disabled_for_store: "الرسائل التسويقية معطّلة لهذا المتجر.",
  marketing_without_store: "رسالة تسويقية بلا متجر، فلا يمكن إرفاق رابط إلغاء الاشتراك.",
  missing_unsubscribe_link: "رسالة تسويقية بلا رابط إلغاء اشتراك، فلم تُرسل.",
  no_provider_configured: "البريد غير مفعّل على المنصة — راجع مالك المنصة.",
  no_recipient_address: "لا عنوان للمستلم.",
  sms_not_configured: "الرسائل النصّية غير مفعّلة على المنصة — راجع مالك المنصة.",
  // ق-551: the platform's own WhatsApp number.
  whatsapp_off: "رسائل واتساب من المنصة غير مفتوحة لهذا المتجر.",
  whatsapp_not_configured: "رسائل واتساب غير مفعّلة على المنصة — راجع مالك المنصة.",
  whatsapp_no_consent: "لا تُرسل العروض بالواتساب: لم يوافق عليها أحد هناك.",
  whatsapp_failed: "لم تصل بالواتساب ({value}).",
  link_expired: "انتهت صلاحيّة رابطها قبل أن تُرسل؛ يطلب صاحبها رابطاً جديداً.",
  provider_threw: "لم يُجب مزوّد البريد.",
  render_failed: "تعذّر تجهيز الرسالة ({value}).",
  http_failed: "رفضها مزوّد البريد ({value}).",
  smtp_failed: "تعذّر الاتصال بمزوّد البريد ({value}).",
  // ق-549: the second sender, asked when the first refuses or does not answer.
  cloudflare_failed: "رفضها المرسل الاحتياطي ({value}).",
  cloudflare_returned: "أعادها بريد المستلم: العنوان خطأ، أو صندوقه لا يستقبل.",
  // ق-576: taken by the first sender, and what became of it afterwards.
  returned_address: "أعادها بريد المستلم: العنوان خطأ، أو لم يعد موجوداً.",
  returned_full: "أعادها بريد المستلم: صندوقه ممتلئ.",
  returned_suppressed:
    "لم تخرج: هذا العنوان أعاد رسالة سابقة أو اشتكى منها، فمزوّد البريد لا يراسله.",
  returned_refused: "أعادها بريد المستلم ({value}).",
  returned_unsent: "استلمها مزوّد البريد ولم يرسلها ({value}).",
  mail_refused_twice: "رفضها مزوّد البريد، ثمّ المرسل الاحتياطي ({value}).",
  stale_claim_recovered: "توقّف العامل أثناء إرسالها.",
  // Sent: the badge says it already.
  http_accepted: "",
  http_accepted_before: "",
  smtp_accepted: "",
  cloudflare_accepted: "",
  whatsapp_accepted: "",
};

export const arMail = {
  willRetry: "تُعاد المحاولة وحدها حتى تمضي 24 ساعة.",
  label: "رسائل لم تصل",
  title: "ما لم يصل، ولماذا",
  hint: "كلّ رسالة تُعاد محاولتها وحدها يوماً كاملاً، ولا تصل مرّتين. وما بقي بعد ذلك، أو رفضه المزوّد، أو أعاده بريد المستلم، يظهر هنا.",
  resend: "أعد الإرسال",
  resendAll: "أعد إرسال كلّ ما فشل هذا الأسبوع",
  confirmAll: "تُرسل من جديد كلّ رسالة فشلت خلال 7 أيّام ورابطها ما زال صالحاً. تتابع؟",
  resent: "عادت {count} إلى الإرسال.",
  resentMore: "عادت {count} إلى الإرسال، وبقي غيرها: اضغط مرّة أخرى.",
  nothing: "لا رسالة تُعاد.",
  empty: "وصل كلّ شيء.",
  loadFailed: "تعذّر تحميل الرسائل.",
  attempts: "{count} محاولة",
  account: "حساب على المنصّة",
};
