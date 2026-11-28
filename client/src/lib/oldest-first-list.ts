/**
 * An oldest-first list read in pages, which the screen also adds to — review batch 7, ت-٨.
 *
 * An order's internal notes come fifty at a time, oldest first. A note the merchant wrote while
 * later pages were still unread was appended at once — after note fifty, ahead of the notes it
 * follows — and then came back again with the last page: shown twice, out of order, under one
 * React key. Until the list's end is on screen a new row waits for its page; pages merge by id.
 */
type Row = { id: string };

/** A page arriving after `current`: rows already shown are not shown twice. */
export function appendPage<T extends Row>(current: T[], page: T[]): T[] {
  const seen = new Set(current.map((row) => row.id));
  return [...current, ...page.filter((row) => !seen.has(row.id))];
}

/** A row the screen just created: shown now only if the end of the list is already shown. */
export function addCreated<T extends Row>(current: T[], created: T, moreToRead: boolean): T[] {
  return moreToRead ? current : appendPage(current, [created]);
}
