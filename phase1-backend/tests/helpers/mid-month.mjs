/**
 * The clock of this process, moved so that today is the fifteenth in Baghdad and time runs on from
 * there: what a rule says of yesterday and of the month is tested the same on every day of it.
 * Import it before the server's own code; the database keeps its own clock.
 */
const Real = Date;
const DAY = 86_400_000;
const BAGHDAD = 3 * 3_600_000;

let ahead = 0;
while (new Real(Real.now() + BAGHDAD + ahead).getUTCDate() !== 15) ahead += DAY;

globalThis.Date = class extends Real {
  constructor(...given) {
    if (given.length === 0) super(Real.now() + ahead);
    else super(...given);
  }
  static now() {
    return Real.now() + ahead;
  }
  static [Symbol.hasInstance](value) {
    return value instanceof Real;
  }
};
