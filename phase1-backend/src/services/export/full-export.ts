/**
 * Ideas study ح-6 (ق-122's open question, «أين بياناتي إن غادرت؟») — everything the store owns,
 * in one ZIP: each kind of thing the CSV a spreadsheet opens, the pictures (images.ts), and a
 * read-me saying what each file is and what is not here. Products and their pictures come back
 * through «استعادة» (restore.ts) — and, since ق-321, the categories, the coupons and the store's
 * settings with them; since ق-429 the delivery rates and the collections, and since ق-454 every
 * detail of a product, its options' costs, its add-ons and the bundles.
 *
 * ق-429: the copy is whole. `tests/store-copy-coverage.guard.mjs` holds every table that belongs
 * to a store to a sheet here, or to a written reason why it stays out.
 */
import { prisma } from "../../db/prisma.js";
import { exportOrdersCsv, exportProductsCsv } from "../csv-transfer.service.js";
import { turns } from "../work/gate.js";
import { CATALOG_SHEETS } from "./catalog-sheets.js";
import { exportCategoriesCsv, exportCouponsCsv } from "./catalog-extras.js";
import { CUSTOMER_SHEETS } from "./customer-sheets.js";
import { exportImages, type LeftOut } from "./images.js";
import { ORDER_SHEETS } from "./order-sheets.js";
import { exportSettingsJson } from "./settings-copy.js";
import { writeSheet, type CopySheet } from "./sheet-walk.js";
import { exportCustomersCsv, exportLedgerCsv, exportReviewsCsv } from "./sheets.js";
import { STORE_SHEETS } from "./store-sheets.js";
import { TILL_SHEETS } from "./till-sheets.js";
import { writeZip } from "./zip.js";

/** ق-428: a copy is packed or read back one at a time; the next one waits its turn. */
export const copyTurn = turns({
  atOnce: 1,
  waiting: 5,
  busy: "نجهّز نسخ متاجر أخرى الآن. حاول بعد دقائق.",
});

const FIRST: [file: string, about: string][] = [
  ["products.csv", "المنتجات وخياراتها (يُعاد استيرادها من «استيراد وتصدير»)"],
  ["orders.csv", "الطلبات كلّها بأسطرها ومبالغها"],
  ["customers.csv", "الزبائن: الاسم والهاتف والبريد وعدد الطلبات ومجموع المكتمل منها"],
  ["ledger.csv", "دفتر القيود الماليّة: كلّ طلب مكتمل وعمولته"],
  ["reviews.csv", "المراجعات وتقييماتها، المخفيّ منها والمسحوب"],
  ["images/", "صور المنتجات بأكبر حجم محفوظ، والشعار والغلاف والبنرات"],
  ["images.csv", "أيّ صورة لأيّ منتج (برمزه) وبأيّ ترتيب"],
  ["banners.csv", "البنرات: أين يظهر كلّ واحد ورابطه"],
  ["categories.csv", "التصنيفات وآباؤها وترتيبها"],
  ["category-images.csv", "أيّ صورة لأيّ تصنيف"],
  ["coupons.csv", "الكوبونات بشروطها (بلا عدد مرّات استعمالها)"],
  ["settings.json", "إعدادات المتجر: الواجهة والنصوص والفاتورة والولاء ومدد الطلبات والإرجاع"],
];

const WHY: Record<LeftOut["why"], string> = {
  size: "لم يتّسع لها حجم النسخة",
  missing: "لم تُوجد في التخزين",
};

/** Every picture that is not in the copy, by name. */
const leftOutLines = (leftOut: LeftOut[]) =>
  leftOut.length === 0
    ? []
    : [
        "",
        `صور لم تدخل النسخة (${leftOut.length}):`,
        ...leftOut.map(({ what, why }) => `- ${what}: ${WHY[why]}`),
      ];

function readMe(store: { name: string }, at: Date, sheets: CopySheet[], leftOut: LeftOut[]) {
  const files = [...FIRST, ...sheets.map(({ file, about }) => [file, about] as const)];
  const width = Math.max(...files.map(([file]) => file.length)) + 2;
  return [
    `نسخة كاملة من بيانات متجر «${store.name}» — أُخذت في ${at.toISOString()}`,
    "",
    ...files.map(([file, about]) => file.padEnd(width) + about),
    "",
    "الملفّات تُفتح في Excel أو Google Sheets.",
    "«استعادة من نسخة» في «استيراد وتصدير» تعيد من هذا الملفّ نفسه المنتجات الناقصة بتفاصيلها",
    "وكلفها وإضافاتها وصورها، والتصنيفات والكوبونات والمجموعات والحزم الناقصة، وأسعار التوصيل",
    "وإعدادات المتجر. منتج الرموز يعود موقوفاً ومخزونه صفر، لأنّ الرموز نفسها ليست هنا.",
    "الطلبات والزبائن وما يخصّهم لا تُستعاد: هي هنا للقراءة.",
    "",
    "وليس في النسخة: كلمات المرور ومفاتيح الربط، والمحادثات، والوصفات الطبّيّة، والرموز الرقميّة،",
    "ومقاطع الفيديو. تجدها في لوحة متجرك.",
    ...leftOutLines(leftOut),
    "",
  ].join("\r\n");
}

/** Writes the copy to `path`. `more`: sheets of tables only their own module may read. */
export async function fullStoreExport(
  storeId: string,
  path: string,
  more: CopySheet[] = [],
  at = new Date()
) {
  const store = await prisma.store.findUniqueOrThrow({
    where: { id: storeId },
    select: { id: true, name: true },
  });
  const ours = [CATALOG_SHEETS, ORDER_SHEETS, TILL_SHEETS, CUSTOMER_SHEETS, STORE_SHEETS];
  const sheets = [...ours.flat(), ...more];
  await writeZip(
    path,
    async (zip) => {
      await zip.rows("products.csv", (write) => exportProductsCsv(store.id, write));
      await zip.rows("orders.csv", (write) => exportOrdersCsv(store.id, {}, write));
      await zip.rows("customers.csv", (write) => exportCustomersCsv(store.id, write));
      await zip.rows("ledger.csv", (write) => exportLedgerCsv(store.id, write));
      await zip.rows("reviews.csv", (write) => exportReviewsCsv(store.id, write));
      await zip.add("categories.csv", await exportCategoriesCsv(store.id));
      await zip.add("coupons.csv", await exportCouponsCsv(store.id));
      await zip.add("settings.json", await exportSettingsJson(store.id));
      for (const sheet of sheets)
        await zip.rows(sheet.file, (write) => writeSheet(sheet, store.id, write));
      const { leftOut } = await exportImages(store.id, zip);
      const text = `\uFEFF${readMe(store, at, sheets, leftOut)}`;
      await zip.add("README.txt", Buffer.from(text, "utf8"));
    },
    at
  );
}
