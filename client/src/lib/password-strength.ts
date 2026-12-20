/**
 * codiq — reading a password's strength in the browser, for the meter under the
 * field (owner request, 2026-08-31).
 *
 * ============================================================================
 * THE ONE RULE THIS FILE MUST NEVER BREAK
 * ============================================================================
 *
 * THE BAR MUST NEVER SAY «قوية» ABOUT SOMETHING THE SERVER WILL REFUSE. That is
 * the failure mode of every strength meter that has ever annoyed anybody: it
 * fills up green, the person presses «إنشاء», and the server answers with a red
 * error about a rule the meter never mentioned. So acceptance is checked FIRST
 * and it dominates — a password the server would reject reads as rejected here,
 * with the same reason, before any scoring happens.
 *
 * ============================================================================
 * ONE RULE, NOT A MIRROR (ق-364)
 * ============================================================================
 *
 * The limits, the list and the checks are `shared/auth/password-rules.ts`, the same module the
 * server refuses with — so the meter cannot call a password fine that the server would refuse
 * for being common. Only the server adds the ten-thousand breach list, too large to ship here.
 *
 * Shipping the short list to the browser costs nothing and reveals nothing — every
 * entry is a password already in every public breach corpus. What it buys is an
 * answer with no round trip, on a keystroke, on a phone, on Iraqi mobile data.
 */
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  isGuessablePassword,
} from "@shared/auth/password-rules";

/** Length past which extra characters stop moving the meter. */
const STRONG_LENGTH = 16;

/** 0 is "the server would refuse this"; 1…4 are shades of accepted. */
export type StrengthLevel = 0 | 1 | 2 | 3 | 4;

interface StrengthCheck {
  id: string;
  /** Written as a thing to DO, not a rule that was broken. */
  label: string;
  met: boolean;
  /** A required rule versus a suggestion that only adds strength. */
  required: boolean;
}

export interface PasswordAssessment {
  /** Whether the server would accept it. The meter never contradicts this. */
  accepted: boolean;
  level: StrengthLevel;
  label: string;
  /** Present only when it would be refused — the same reason the server gives. */
  reason: string | null;
  checks: StrengthCheck[];
  /** True before anything is typed: show the guidance, hide the bar. */
  empty: boolean;
}

/** How many different kinds of character appear. Measured, never REQUIRED. */
function characterClasses(password: string): number {
  let classes = 0;
  if (/[a-z]/.test(password)) classes += 1;
  if (/[A-Z]/.test(password)) classes += 1;
  if (/[0-9]/.test(password)) classes += 1;
  // ASCII punctuation only, so a non-Latin letter is not counted twice — once
  // as a «symbol» here and again as its own script below.
  if (/[^a-zA-Z0-9\u0080-\uFFFF]/.test(password)) classes += 1;
  // Arabic, and every other script, counts as its own kind. Without this an
  // Arabic passphrase scores as though it contained nothing at all — on a
  // platform whose people write Arabic.
  if (/[\u0080-\uFFFF]/.test(password)) classes += 1;
  return classes;
}

const LABELS: Record<StrengthLevel, string> = {
  0: "غير مقبولة",
  1: "ضعيفة",
  2: "متوسطة",
  3: "قوية",
  4: "قوية جداً",
};

export function assessPassword(password: string): PasswordAssessment {
  const length = password.length;
  const longEnough = length >= PASSWORD_MIN_LENGTH;
  const notCommon = length > 0 && !isGuessablePassword(password);

  const checks: StrengthCheck[] = [
    {
      id: "length",
      label: `${PASSWORD_MIN_LENGTH} خانات على الأقل`,
      met: longEnough,
      required: true,
    },
    { id: "common", label: "ليست من كلمات المرور الشائعة", met: notCommon, required: true },
    // Suggestions, not rules. The owner asked for no composition requirements,
    // so these say what would make it STRONGER and refusing them costs nothing.
    {
      id: "longer",
      label: "12 خانة أو أكثر تجعلها أقوى بكثير",
      met: length >= 12,
      required: false,
    },
    {
      id: "variety",
      label: "خلط الحروف والأرقام والرموز يزيدها قوة",
      met: characterClasses(password) >= 2,
      required: false,
    },
  ];

  if (length === 0) {
    return { accepted: false, level: 0, label: "", reason: null, checks, empty: true };
  }

  if (!longEnough) {
    return {
      accepted: false,
      level: 0,
      label: LABELS[0],
      reason: `أقصر من ${PASSWORD_MIN_LENGTH} خانات.`,
      checks,
      empty: false,
    };
  }
  if (length > PASSWORD_MAX_LENGTH) {
    return {
      accepted: false,
      level: 0,
      label: LABELS[0],
      reason: `أطول من ${PASSWORD_MAX_LENGTH} خانة.`,
      checks,
      empty: false,
    };
  }
  if (!notCommon) {
    return {
      accepted: false,
      level: 0,
      label: LABELS[0],
      reason: "هذه من أكثر كلمات المرور استعمالاً، وهي أول ما يُجرَّب.",
      checks,
      empty: false,
    };
  }

  // Accepted. Now — and only now — how strong.
  //
  // Length carries most of the weight because it genuinely does: a long
  // passphrase of ordinary words beats a short one full of symbols, and telling
  // people otherwise is how «P@ss1!» came to be believed strong.
  let score = 0;
  if (length >= 10) score += 1;
  if (length >= 12) score += 1;
  if (length >= STRONG_LENGTH) score += 1;
  if (characterClasses(password) >= 3) score += 1;

  const level = Math.min(4, Math.max(1, score)) as StrengthLevel;
  return { accepted: true, level, label: LABELS[level], reason: null, checks, empty: false };
}
