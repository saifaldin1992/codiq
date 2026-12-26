# الصلاحيّات — مرجع مولَّد

> مولَّد من الشيفرة بـ `node tools/reference-docs.mjs`؛ لا تحرّره باليد.
> `--check` في CI يفشل إن تأخّر.

ثلاث طبقات، ولكلّ طبقة قائمة رموز ومصفوفة أدوار. الخادم يقرأ الدور والاستثناءات من القاعدة في كلّ
طلب حسّاس، ولا يثق بدورٍ أو صلاحيّة تأتي في جسم الطلب. صاحب المتجر وصاحب المنصّة يملكان كلّ شيء
في نطاقهما ولا يظهران في المصفوفات. الاستثناءات الفرديّة (منح أو سحب رمز لعضو بعينه) تُدار من شاشة
الفريق، والجدول هنا هو ما يحمله الدور قبلها.

## ١. موظّفو المتجر — عدد الرموز: 19

المصدر: [`staff-permissions.ts`](../../phase1-backend/src/auth/staff-permissions.ts).

| الصلاحيّة | `store_manager` | `store_staff` |
|---|:-:|:-:|
| `catalog.products.view` | ✓ | ✓ |
| `catalog.products.create` | ✓ |  |
| `catalog.products.update` | ✓ |  |
| `catalog.products.delete` | ✓ |  |
| `catalog.categories.manage` | ✓ |  |
| `inventory.update` | ✓ | ✓ |
| `orders.view` | ✓ | ✓ |
| `orders.update` | ✓ | ✓ |
| `customers.view` | ✓ |  |
| `customers.manage` | ✓ |  |
| `team.manage` | ✓ |  |
| `settings.manage` | ✓ |  |
| `catalog.trash.view` | ✓ |  |
| `catalog.trash.restore` | ✓ |  |
| `catalog.audit.view` | ✓ |  |
| `pos.sell` | ✓ | ✓ |
| `messages.reply` | ✓ |  |
| `pos.return` | ✓ |  |
| `catalog.costs.manage` |  |  |

**مفاتيح API (ق-323):** المفتاح يحمل من هذه الرموز ما قبل `customers.manage` فقط
(عددها 9):
`catalog.products.view`، `catalog.products.create`، `catalog.products.update`، `catalog.products.delete`، `catalog.categories.manage`، `inventory.update`، `orders.view`، `orders.update`، `customers.view`.

## ٢. فريق التاجر عبر متاجره — عدد الرموز: 4

المصدر: [`merchant-membership.ts`](../../phase1-backend/src/auth/merchant-membership.ts). دور `manager` يُسقِط
أيضاً صلاحيّات المتجر كاملةً على كلّ متجر للتاجر.

| الصلاحيّة | `manager` | `accountant` |
|---|:-:|:-:|
| `merchant.stores.manage` | ✓ |  |
| `merchant.finance.view` |  | ✓ |
| `merchant.subscription.manage` |  |  |
| `merchant.team.manage` |  |  |

## ٣. فريق المنصّة — عدد الرموز: 13

المصدر: [`platform-permissions.ts`](../../phase1-backend/src/auth/platform-permissions.ts). ما لا رمز له (نِسَب
العمولة، أرشفة الباقات، فريق المنصّة نفسه، توثيق المتاجر) لصاحب المنصّة وحده.

| الصلاحيّة | `registrations_admin` | `accountant` | `supervisor` |
|---|:-:|:-:|:-:|
| `overview.view` | ✓ | ✓ | ✓ |
| `registrations.approve` | ✓ |  | ✓ |
| `merchants.manage` | ✓ |  | ✓ |
| `plans.manage` |  |  | ✓ |
| `finance.view` |  | ✓ | ✓ |
| `finance.settle` |  | ✓ | ✓ |
| `orders.oversee` | ✓ |  | ✓ |
| `brand.manage` |  |  | ✓ |
| `audit.view` |  |  | ✓ |
| `services.manage` |  |  | ✓ |
| `availability.manage` |  |  | ✓ |
| `merchants.message` | ✓ |  | ✓ |
| `messages.moderate` | ✓ |  | ✓ |
