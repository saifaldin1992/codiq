# روابط Webhooks للمتجر (ق-331، المرحلة 24-د)

صاحب المتجر يضع عنواناً (https) في **الإعدادات ← روابط Webhooks**، فنرسل إليه طلب `POST` بـJSON
لحظة حدوث ما اختاره. المفاتيح (ق-323) تسأل المتجر، والروابط تُخبر نظامك دون أن يسأل.

## الأحداث

| الحدث | متى | `data` |
|---|---|---|
| `order.created` | طلب من المتجر أو السوق، أو طلب يدويّ، أو استبدال، أو بيع كاشير | `orderId` · `orderNumber` · `source` (`storefront`/`manual`/`exchange`/`pos`) · `totalIqd` |
| `order.status_changed` | أيّ انتقال في حالة الطلب | `orderId` · `orderNumber` · `from` · `to` |
| `customer.registered` | زبون أنشأ حساباً في متجرك | `customerId` |
| `ping` | زرّ «أرسل تجربة» وحده | `{}` |

الحمولة **رفيعة عمداً**: لا اسم الزبون ولا هاتفه ولا عنوانه. اطلب التفاصيل بمفتاح API.

```json
{ "id": "…uuid…", "type": "order.created", "createdAt": "2026-12-19T19:00:00.000Z",
  "store": "my-store", "data": { "orderId": "…", "orderNumber": "…", "source": "storefront", "totalIqd": 25000 } }
```

## الترويسات

- `Codiq-Event` — اسم الحدث.
- `Codiq-Event-Id` — ثابت عبر كلّ المحاولات: إن رأيته من قبل فتجاهل التكرار.
- `Codiq-Delivery-Attempt` — رقم المحاولة (١ إلى ٨).
- `Codiq-Signature` — `t=<ثوانٍ يونكس>,v1=<hex>`.

## التحقّق من التوقيع (Node)

```js
import { createHmac, timingSafeEqual } from "node:crypto";

function verify(rawBody, header, secret) {
  const { t, v1 } = Object.fromEntries(header.split(",").map((p) => p.split("=")));
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return false; // أقدم من خمس دقائق
  const expected = createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex");
  return timingSafeEqual(Buffer.from(expected), Buffer.from(v1));
}
```

احسب على **النصّ الخام** كما وصل، لا على JSON بعد إعادة تسلسله.

## الإجابة وإعادة المحاولة

- أيّ `2xx` خلال **١٠ ثوانٍ** نجاح. ما سواه (ومنه `3xx`، فلا نتبع التحويل) فشل.
- بعد الفشل نعيد بعد ٣٠ دقيقة، ثم ١، ٢، ٤، ٨، ١٦، ٢٤ ساعة — **٨ محاولات في نحو ٥٥ ساعة**.
- إن فشلت الثماني **يتوقّف الرابط** ولا نرسل إليه جديداً حتى تضغط «شغّله من جديد».
- آخر ٢٠ إرسالاً تظهر في الشاشة، والسجلّ يُحذف بعد ٣٠ يوماً.

## ما يُرفض

- `http://`، واسم مستخدم أو كلمة مرور داخل العنوان، ورقم IP بدل الاسم، و`localhost` و`.local` و`.internal`.
- اسم يُحلّ لحظة الاتّصال إلى عنوان داخليّ (127/8، 10/8، 172.16/12، 192.168/16، 169.254/16، 100.64/10، ::1، fc00::/7 …):
  نفحص العنوان الذي نتّصل به فعلاً، فلا يمرّ اسمٌ غيّر وجهته بعد الحفظ.

## المصادر

- Stripe — التوقيع `t=…,v1=…` (HMAC-SHA256)، وسماح خمس دقائق في مكتباتها، وإعادة المحاولة حتى ثلاثة أيام:
  https://docs.stripe.com/webhooks
- Shopify — ٨ محاولات في ٤ ساعات ثم يُحذف الاشتراك، ومهلة الإجابة ٥ ثوانٍ:
  https://shopify.dev/docs/apps/build/webhooks/troubleshooting-webhooks

**لماذا تختلف أرقامنا قليلاً:** نأخذ عدد Shopify (٨) ونمدّها على يومين لا ٤ ساعات، لأنّ نظام التاجر قد يتوقّف ليلةً
كاملة، وتبقى دون الأيام الثلاثة عند Stripe. ومهلتنا ١٠ ثوانٍ لا ٥ لأنّ اتّصالات العراق أبطأ. وعند الفشل نوقف الرابط ولا نحذفه.
