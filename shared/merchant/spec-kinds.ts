/**
 * ق-531 — the spec boxes a kind of product is ready with. The kind is read from the names of the
 * product's category and the ones above it, and the merchant may pick another. What is kept on the
 * product is only the boxes he filled, in this order.
 */
import { normalizeArabicV2 } from "../search/arabic-normalize";

type SpecKind = {
  key: string;
  name: string;
  /** Words of a category's name that mean this kind, with or without «ال». */
  words: readonly string[];
  boxes: readonly string[];
};

export const SPEC_KINDS: readonly SpecKind[] = [
  {
    key: "phones",
    name: "هواتف",
    words: ["هاتف", "هواتف", "موبايل", "موبايلات", "جوال", "جوالات", "ايفون", "phone", "phones"],
    boxes: [
      "الشركة",
      "الذاكرة",
      "الرام",
      "الشاشة",
      "البطارية",
      "الكاميرا",
      "عدد الشرائح",
      "الضمان",
    ],
  },
  {
    key: "computers",
    name: "حاسبات",
    words: ["حاسبه", "حاسبات", "لابتوب", "لابتوبات", "كمبيوتر", "كمبيوترات", "laptop", "laptops"],
    boxes: ["الشركة", "المعالج", "الرام", "التخزين", "كرت الشاشة", "حجم الشاشة", "الضمان"],
  },
  {
    key: "perfumes",
    name: "عطور",
    words: ["عطر", "عطور", "بخور", "عود", "perfume", "perfumes"],
    boxes: ["الشركة", "الحجم", "التركيز", "لمن", "النوتات", "بلد الصنع"],
  },
  {
    key: "beauty",
    name: "تجميل وعناية",
    words: ["تجميل", "مكياج", "عنايه", "كوزمتك", "شامبو", "كريم", "كريمات", "makeup", "beauty"],
    boxes: ["الشركة", "الحجم", "نوع البشرة أو الشعر", "المكونات", "الصلاحية", "بلد الصنع"],
  },
  {
    key: "shoes",
    name: "أحذية وحقائب",
    words: ["حذاء", "احذيه", "حقيبه", "حقائب", "جنطه", "جنط", "شنط", "shoes", "bags"],
    boxes: ["المادة", "النعل", "نوع الإغلاق", "لمن", "بلد الصنع"],
  },
  {
    key: "clothes",
    name: "ملابس",
    words: [
      "ملابس",
      "ازياء",
      "قميص",
      "قمصان",
      "فستان",
      "فساتين",
      "بنطلون",
      "بناطيل",
      "عبايه",
      "عبايات",
      "حجاب",
      "تيشيرت",
      "clothes",
      "fashion",
    ],
    boxes: ["القماش", "القصة", "لمن", "طريقة الغسل", "بلد الصنع"],
  },
  {
    key: "watches",
    name: "ساعات ومجوهرات",
    words: ["ساعه", "ساعات", "مجوهرات", "ذهب", "فضه", "اكسسوارات", "watches", "jewellery"],
    boxes: ["الشركة", "المادة", "الحجم", "مقاومة الماء", "لمن", "الضمان"],
  },
  {
    key: "appliances",
    name: "أجهزة منزلية",
    words: ["اجهزه", "ثلاجه", "ثلاجات", "غساله", "غسالات", "مكيف", "مكيفات", "سبلت", "كهربائيات"],
    boxes: ["الشركة", "السعة", "استهلاك الكهرباء", "الأبعاد", "الضمان", "بلد الصنع"],
  },
  {
    key: "furniture",
    name: "أثاث وديكور",
    words: ["اثاث", "ديكور", "مفروشات", "سجاد", "كراسي", "طاولات", "furniture"],
    boxes: ["المادة", "الأبعاد", "اللون", "التركيب", "بلد الصنع"],
  },
  {
    key: "food",
    name: "أطعمة ومشروبات",
    words: ["طعام", "اطعمه", "مشروبات", "حلويات", "حلاوه", "قهوه", "شاي", "تمر", "food"],
    boxes: ["الوزن", "المكونات", "الصلاحية", "طريقة الحفظ", "بلد الصنع"],
  },
  {
    key: "books",
    name: "كتب وقرطاسية",
    words: ["كتاب", "كتب", "روايات", "قرطاسيه", "books"],
    boxes: ["المؤلف", "دار النشر", "عدد الصفحات", "اللغة", "الغلاف"],
  },
  {
    key: "toys",
    name: "ألعاب وأطفال",
    words: ["لعبه", "العاب", "اطفال", "رضع", "toys", "kids"],
    boxes: ["العمر المناسب", "المادة", "البطارية", "بلد الصنع"],
  },
  {
    key: "general",
    name: "منتج عام",
    words: [],
    boxes: ["الشركة", "المادة", "الأبعاد", "الوزن", "بلد الصنع", "الضمان"],
  },
];

export const specKind = (key: string) =>
  SPEC_KINDS.find((kind) => kind.key === key) ?? SPEC_KINDS[SPEC_KINDS.length - 1]!;

/** A name's words as search reads them, each without its «ال». */
const wordsOf = (name: string) =>
  normalizeArabicV2(name)
    .split(/[\s\-_,،.&+()/]+/)
    .map((word) => (word.length > 4 && word.startsWith("ال") ? word.slice(2) : word));

/** The kind a product is of, by its category's name first and then the ones above it. */
export function kindOfNames(names: readonly string[]): SpecKind {
  for (const name of names) {
    const said = new Set(wordsOf(name));
    const kind = SPEC_KINDS.find(({ words }) => words.some((word) => said.has(wordsOf(word)[0]!)));
    if (kind) return kind;
  }
  return specKind("general");
}

export type Spec = { name: string; value: string };

/** What is kept: the filled boxes of the kind in its order, then what was written by hand. */
export const filledSpecs = (boxes: readonly string[], written: Record<string, string>): Spec[] =>
  boxes
    .map((name) => ({ name, value: (written[name] ?? "").trim() }))
    .filter(({ value }) => value !== "");
