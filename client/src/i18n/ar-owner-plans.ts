/** The owner’s plan numbers: the market’s commission and the free months of a year. */
export const arOwnerPlans = {
  "marketCommission.title": "عمولة السوق",
  "marketCommission.hint":
    "تُقتطع من طلبات السوق وحدها. طلبات متجر التاجر نفسه بلا عمولة (ق-300). التغيير يسري على الطلبات التي تكتمل بعده.",
  "marketCommission.label": "النسبة من قيمة المنتجات (%)",
  "marketCommission.save": "حفظ",
  "marketCommission.saved": "حُفظت عمولة السوق: {percent}%.",
  "marketCommission.invalid": "اكتب نسبة بين 0 و30، مثل 3 أو 2.5.",
  "marketCommission.loadFailed": "تعذّر تحميل عمولة السوق.",
  "annualMonths.title": "الاشتراك السنويّ",
  "annualMonths.hint":
    "عدد الأشهر المجّانيّة حين يدفع التاجر سنة كاملة. يسري على الدفعات السنويّة القادمة فقط.",
  "annualMonths.label": "الأشهر المجّانيّة في السنويّ لباقة {plan}",
  "annualMonths.save": "حفظ",
  "annualMonths.saved": "باقة {plan}: صارت الأشهر المجّانيّة في السنويّ {months}.",
  "annualMonths.invalid": "اكتب عدداً صحيحاً بين 0 و11.",
  "annualMonths.loadFailed": "تعذّر تحميل الباقات.",
} as const;
