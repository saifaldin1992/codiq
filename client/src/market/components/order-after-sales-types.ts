/** Shapes this screen reads from the server, kept beside it so the screen file stays readable. */
export type Reason = { code: string; label: string };

export type AfterSalesOptions = {
  cancelReasons: Reason[];
  returnReasons: Reason[];
  ratingTags: Reason[];
  ratingWindowDays: number;
  returnWindowDays: number;
};
