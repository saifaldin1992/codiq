/** «أسعار التوصيل»: the merchant's fee for each governorate (ع-5, ق-476). */
export const arDeliveryRates = {
  "deliveryRates.label": "أسعار التوصيل حسب المحافظة",
  "deliveryRates.title": "أين يوصّل متجرك وبكم؟",
  "deliveryRates.hint":
    "لا يقبل المتجر أي طلب شراء لمحافظة غير مفعّلة هنا. فعّل المحافظات التي تغطيها وحدّد سعر التوصيل بالدينار العراقي.",
  "deliveryRates.noStore": "افتح اللوحة عبر مسار متجر محدد قبل إدارة التوصيل.",
  "deliveryRates.denied": "لا تملك صلاحية إدارة الإعدادات.",
  "deliveryRates.failed": "تعذر تنفيذ الطلب.",
  "deliveryRates.badAmount": "سعر التوصيل يجب أن يكون رقمًا صحيحًا غير سالب بالدينار العراقي.",
  "deliveryRates.saved": "حُفظ سعر التوصيل لمحافظة {governorate}.",
  "deliveryRates.enabled": "المحافظات المفعّلة: {on} من {all}",
  "deliveryRates.currency": "د.ع",
  "deliveryRates.how": "يُحفظ السعر عند مغادرة الحقل أو بضغط Enter، ويُحفظ التفعيل فور تبديله.",
  "deliveryRates.reload": "تحديث",
  "deliveryRates.suggested": "مقترح",
  "deliveryRates.review":
    "هذه أسعار مقترحة، ومتجرك يستقبل الطلبات بها الآن. غيّر ما لا يناسبك، أو اعتمدها كما هي.",
  "deliveryRates.accept": "اعتمد الأسعار",
  "deliveryRates.accepted": "اعتُمدت أسعار التوصيل كما هي.",
  "deliveryRates.free": "التوصيل مجاني للزبون",
  "deliveryRates.freeCount":
    "سعر التوصيل صفر في {count} من المحافظات المفعّلة، فلا يدفع الزبون أجرة التوصيل إليها.",
  "deliveryRates.from.title": "توصيل مجاني فوق مبلغ",
  "deliveryRates.from.hint":
    "الطلب الذي تبلغ منتجاته هذا المبلغ بعد الخصم لا يدفع زبونه أجرة التوصيل، إلى كلّ المحافظات. وسلّته تقول له كم بقي.",
  "deliveryRates.from.label": "مجاني من (د.ع)",
  "deliveryRates.from.save": "احفظ",
  "deliveryRates.from.stop": "أوقف",
  "deliveryRates.from.bad": "اكتب المبلغ رقماً صحيحاً أكبر من صفر.",
  "deliveryRates.from.on": "صار التوصيل مجانياً لكلّ طلب تبلغ منتجاته {amount}.",
  "deliveryRates.from.stopped": "أُوقف التوصيل المجاني فوق مبلغ.",
  "deliveryRates.all.label": "سعر واحد لكلّ المحافظات",
  "deliveryRates.all.button": "طبّق على كلّ المحافظات",
  "deliveryRates.all.hint": "يغيّر السعر في كلّ المحافظات ويفعّلها كلّها.",
  "deliveryRates.all.free": "السعر صفر: يصير التوصيل مجانياً إلى كلّ المحافظات.",
  "deliveryRates.all.done": "صار سعر التوصيل {amount} د.ع في كلّ المحافظات، وكلّها مفعّلة.",
} as const;
