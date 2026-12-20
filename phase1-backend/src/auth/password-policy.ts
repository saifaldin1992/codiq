/**
 * Phase 19-أ — what makes a password acceptable. The platform's ONE policy.
 *
 * ============================================================================
 * EIGHT, NOT TWELVE — AND WHY THAT IS NOT A WEAKENING
 * ============================================================================
 *
 * The owner asked for eight. That is the right call, and it is worth writing
 * down why rather than treating it as a concession.
 *
 * A length floor buys far less than it appears to. It stops nothing that a
 * person actually chooses: «12345678» is eight characters, and so is
 * «password». Raising the floor to twelve does not make people pick better
 * passwords — it makes them pick «password1234», write it on a note, or reuse
 * the one they already use everywhere. Mainstream guidance moved years ago from
 * "longer and with a symbol in it" to "eight minimum, and REFUSE THE ONES
 * PEOPLE ACTUALLY PICK", precisely because the second is what attackers try.
 *
 * So the floor comes down to eight AND the guessing list goes in. Without the
 * list this change would genuinely weaken the platform, because «12345678»
 * would become a legal password for a merchant who handles other people's cash.
 * With it, this is stricter than what came before: «passwordpassword» passed the
 * twelve-character rule and fails this one.
 *
 * NO COMPOSITION RULES. Nothing here demands an uppercase letter or a symbol.
 * Those rules are why people end with «Password1!» — they push everyone into
 * the same tiny corner of the keyspace, which is the corner attackers search
 * first. The owner's phrasing — "letters or digits or symbols" — is exactly
 * right: what the characters ARE is not the platform's business.
 *
 * ============================================================================
 * WHAT ELSE HAS TO BE TRUE FOR EIGHT TO BE SAFE
 * ============================================================================
 *
 * Guessing is online, not offline, so it is bounded by the rate limit already
 * on every login route (30 attempts per 10 minutes) and by bcrypt at cost 12.
 * The list below closes the gap those two leave open: an attacker who only ever
 * tries the two hundred passwords people actually use.
 *
 * THE OWNER'S ACCOUNT IS THE ONE EXCEPTION WORTH ARGUING ABOUT, and it is
 * handled elsewhere and better: he has TOTP (ق-123). A second factor is worth
 * more than four extra characters, and unlike a length rule it defends against
 * a password that leaked rather than one that was guessed.
 */
import { HttpError } from "./auth.errors.js";
import { isBreachedCommonPassword } from "./breached-passwords.js";
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  isGuessablePassword,
} from "../../../shared/auth/password-rules.js";

export { PASSWORD_MIN_LENGTH };

/**
 * Throws if the password is one the platform will not accept.
 *
 * Two distinct codes on purpose. "Too short" and "everybody uses that one" are
 * different problems with different fixes, and a person told only "invalid
 * password" will retry with something equally guessable. The messages say what
 * to do, in Arabic, because this is an Arabic-first platform and a person
 * choosing a password is exactly who a Latin-script error fails.
 */
export function assertPasswordAcceptable(password: unknown): string {
  if (typeof password !== "string" || password.length < PASSWORD_MIN_LENGTH) {
    throw new HttpError(
      400,
      "WEAK_PASSWORD",
      `كلمة المرور يجب أن تتكون من ${PASSWORD_MIN_LENGTH} خانات على الأقل — حروف أو أرقام أو رموز، كما تشاء.`
    );
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    throw new HttpError(400, "WEAK_PASSWORD", `كلمة المرور أطول من ${PASSWORD_MAX_LENGTH} خانة.`);
  }

  // The shared rule (shared/auth/password-rules.ts) plus the breach list: exact match only,
  // so a password that merely CONTAINS a common word is not refused for reasons nobody
  // could guess. The list is ten thousand entries, which is why it stays on the server.
  const tooCommon =
    isGuessablePassword(password) || isBreachedCommonPassword(password.toLowerCase());

  if (tooCommon) {
    throw new HttpError(
      400,
      "COMMON_PASSWORD",
      "هذه من أكثر كلمات المرور استعمالاً، وهي أول ما يُجرَّب. اختر شيئاً لا يخمّنه أحد — عبارة قصيرة تذكرها أنت وحدك تكفي."
    );
  }
  return password;
}
