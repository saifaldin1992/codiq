/** Where one count is read and written. */
export const countUrls = (slug: string, id: string) => ({
  itself: `/api/merchant/stores/${slug}/inventory/counts/${id}`,
  finish: `/api/merchant/stores/${slug}/inventory/counts/${id}/finish`,
  report: `/api/merchant/stores/${slug}/inventory/counts/${id}/report.xlsx`,
  lines: (asked: URLSearchParams) =>
    `/api/merchant/stores/${slug}/inventory/counts/${id}/lines?${asked}`,
  line: (variantId: string) =>
    `/api/merchant/stores/${slug}/inventory/counts/${id}/lines/${variantId}`,
  reason: (variantId: string) =>
    `/api/merchant/stores/${slug}/inventory/counts/${id}/lines/${variantId}/reason`,
  differences: `/api/merchant/stores/${slug}/inventory/counts/${id}/differences?limit=50`,
});
export type CountUrls = ReturnType<typeof countUrls>;
