/** `hour` UTC, `days` days back — and never later than now, whatever the hour the seed runs at. */
export function daysAgo(days: number, hour = 11): Date {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - days);
  date.setUTCHours(hour, 0, 0, 0);
  return new Date(Math.min(date.valueOf(), Date.now()));
}
