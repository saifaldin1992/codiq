/** ق-537 — what is told beside a product; null is a number that is not told. */
export type ProductNumbers = {
  id: string;
  left: number | null;
  sold: number | null;
  options: { id: string; left: number | null }[];
};
