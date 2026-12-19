/**
 * Ideas study ح-6 (ق-122's open question, «أين بياناتي إن غادرت؟») — everything the store owns,
 * in one ZIP: products, orders, customers, the finance ledger and the reviews, each the CSV a
 * spreadsheet opens, the product pictures (images.ts), and a read-me saying what each file is.
 * Products and their pictures come back through «استعادة» (restore.ts) — and, since ق-321, the
 * categories, the coupons and the store's settings with them.
 */
import { prisma } from "../../db/prisma.js";
import { exportOrdersCsv, exportProductsCsv } from "../csv-transfer.service.js";
import { exportCategoriesCsv, exportCouponsCsv } from "./catalog-extras.js";
import { exportImages } from "./images.js";
import { exportSettingsJson } from "./settings-copy.js";
import { exportCustomersCsv, exportLedgerCsv, exportReviewsCsv } from "./sheets.js";
import { zipFiles } from "./zip.js";

type Write = (chunk: string) => void;

async function sheet(fill: (write: Write) => Promise<void>) {
  const parts: string[] = [];
  await fill((chunk) => parts.push(chunk));
  return Buffer.from(parts.join(""), "utf8");
}

function readMe(store: { name: string }, at: Date, omitted: number) {
  return [
    `نسخة كاملة من بيانات متجر «${store.name}» — أُخذت في ${at.toISOString()}`,
    "",
    "products.csv   المنتجات ومتغيّراتها (يُعاد استيرادها من «استيراد وتصدير»)",
    "orders.csv     الطلبات كلّها بأسطرها ومبالغها",
    "customers.csv  الزبائن: الاسم والهاتف والبريد وعدد الطلبات ومجموع المكتمل منها",
    "ledger.csv     دفتر القيود الماليّة: كلّ طلب مكتمل وعمولته",
    "reviews.csv    المراجعات وتقييماتها، المخفيّ منها والمسحوب",
    "images/        صور المنتجات بأكبر حجم محفوظ",
    "images.csv     أيّ صورة لأيّ منتج (بالـ SKU) وبأيّ ترتيب",
    "categories.csv التصنيفات وآباؤها",
    "coupons.csv    الكوبونات بشروطها (بلا عدد مرّات استعمالها)",
    "settings.json  إعدادات المتجر: الواجهة والنصوص والفاتورة والولاء ومدد الطلبات والإرجاع",
    "",
    "الملفّات بترميز UTF-8 وتُفتح في Excel أو Google Sheets.",
    "«استعادة من نسخة» في «استيراد وتصدير» تعيد من هذا الملفّ نفسه المنتجات الناقصة وصورها،",
    "والتصنيفات والكوبونات الناقصة، وإعدادات المتجر. الطلبات والزبائن لا تُستعاد.",
    ...(omitted ? [`${omitted} صورة لم تدخل النسخة لأنّ حجمها تجاوز الحدّ.`] : []),
    "",
  ].join("\r\n");
}

export async function fullStoreExport(storeId: string, at = new Date()) {
  const store = await prisma.store.findUniqueOrThrow({
    where: { id: storeId },
    select: { id: true, name: true },
  });
  const images = await exportImages(store.id);
  const files = [
    { name: "products.csv", data: await sheet((w) => exportProductsCsv(store.id, w)) },
    { name: "orders.csv", data: await sheet((w) => exportOrdersCsv(store.id, {}, w)) },
    { name: "customers.csv", data: await sheet((w) => exportCustomersCsv(store.id, w)) },
    { name: "ledger.csv", data: await sheet((w) => exportLedgerCsv(store.id, w)) },
    { name: "reviews.csv", data: await sheet((w) => exportReviewsCsv(store.id, w)) },
    { name: "images.csv", data: images.manifest },
    { name: "categories.csv", data: await exportCategoriesCsv(store.id) },
    { name: "coupons.csv", data: await exportCouponsCsv(store.id) },
    { name: "settings.json", data: await exportSettingsJson(store.id) },
    ...images.files,
    { name: "README.txt", data: Buffer.from(`\uFEFF${readMe(store, at, images.omitted)}`, "utf8") },
  ];
  return zipFiles(files, at);
}
