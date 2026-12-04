/** The platform's legal pages: their public paths and their API kinds. */
export const LEGAL_PAGES = [
  { slug: "terms", kind: "terms", label: "شروط الاستخدام" },
  { slug: "privacy", kind: "privacy", label: "سياسة الخصوصية" },
  { slug: "merchant-terms", kind: "merchant_terms", label: "شروط التجّار" },
] as const;
export type LegalKind = (typeof LEGAL_PAGES)[number]["kind"];

export const legalPath = (slug: (typeof LEGAL_PAGES)[number]["slug"]) => `/legal/${slug}`;

export type LegalDocument = {
  kind: LegalKind;
  version: number;
  title: string;
  body: string;
  isDefault: boolean;
  publishedAt: string | null;
};
