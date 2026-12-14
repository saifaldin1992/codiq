/**
 * Ideas study ح-6 (ق-122's open question, «أين بياناتي إن غادرت؟») — everything the store owns,
 * in one ZIP: products, orders, customers, the finance ledger and the reviews, each the CSV a
 * spreadsheet opens, and a read-me saying what each file is. Product images are not inside —
 * the read-me says so rather than letting the merchant find out later.
 */
import { prisma } from "../../db/prisma.js";
import { exportOrdersCsv, exportProductsCsv } from "../csv-transfer.service.js";
import { exportCustomersCsv, exportLedgerCsv, exportReviewsCsv } from "./sheets.js";
import { zipFiles } from "./zip.js";

type Write = (chunk: string) => void;

async function sheet(fill: (write: Write) => Promise<void>) {
  const parts: string[] = [];
  await fill((chunk) => parts.push(chunk));
  return Buffer.from(parts.join(""), "utf8");
}

function readMe(store: { name: string }, at: Date) {
  return [
    `نسخة كاملة من بيانات متجر «${store.name}» — أُخذت في ${at.toISOString()}`,
    "",
    "products.csv   المنتجات ومتغيّراتها (يُعاد استيرادها من «استيراد وتصدير»)",
    "orders.csv     الطلبات كلّها بأسطرها ومبالغها",
    "customers.csv  الزبائن: الاسم والهاتف والبريد وعدد الطلبات ومجموع المكتمل منها",
    "ledger.csv     دفتر القيود الماليّة: كلّ طلب مكتمل وعمولته",
    "reviews.csv    المراجعات وتقييماتها، المخفيّ منها والمسحوب",
    "",
    "الملفّات بترميز UTF-8 وتُفتح في Excel أو Google Sheets.",
    "صور المنتجات غير مضمّنة في هذه النسخة.",
    "",
  ].join("\r\n");
}

export async function fullStoreExport(storeId: string, at = new Date()) {
  const store = await prisma.store.findUniqueOrThrow({
    where: { id: storeId },
    select: { id: true, name: true },
  });
  const files = [
    { name: "products.csv", data: await sheet((w) => exportProductsCsv(store.id, w)) },
    { name: "orders.csv", data: await sheet((w) => exportOrdersCsv(store.id, {}, w)) },
    { name: "customers.csv", data: await sheet((w) => exportCustomersCsv(store.id, w)) },
    { name: "ledger.csv", data: await sheet((w) => exportLedgerCsv(store.id, w)) },
    { name: "reviews.csv", data: await sheet((w) => exportReviewsCsv(store.id, w)) },
    { name: "README.txt", data: Buffer.from(`\uFEFF${readMe(store, at)}`, "utf8") },
  ];
  return zipFiles(files, at);
}
