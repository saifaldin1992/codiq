/**
 * Guard — every public read names its cache policy (video tip #27).
 *
 * The storefront's reads, the market's lists and every byte route already carry a
 * directive (`cachePublicStorefront`, a literal `cache-control`, or the stream's
 * own). The ones that did not were not a decision anybody made: the legal pages,
 * the plans, the landing page, the help centre, a campaign page and four option
 * lists went out with NO directive. Nothing in the chain may keep such an answer,
 * so every visitor's every view reached the database for a document that changes
 * a few times a year. That is drift, and only a ratchet stops drift.
 *
 * THE RULE. A GET under `/market`, `/public`, `/legal` or `/store/:storeSlug`
 * passes when its handler does ONE of these:
 *   - names a policy: `cache-control`, `cachePublic…(`, `privateAnswer(`, or
 *     `streamVideo(` (which takes the directive as an argument);
 *   - reads an identity: `require…`/`optional…` Shopper, Customer or Actor,
 *     `shopperParty(`/`customerParty(`, `shopperToken(`/`customerToken(`, or a cart
 *     (`cartOf(`, `guestCartToken(`).
 *     Such an answer is ق-230's: the middleware in `http/app.ts` stamps `no-store`
 *     on every request carrying an identity, the guest-cart cookie included. And
 *     one that is anonymous ON THIS REQUEST must still not be shared: a CDN keys on
 *     the URL alone and would serve the guest copy to a shopper who signed in.
 *
 * Anything else fails here, by name.
 *
 * Run: pnpm readcache:guard
 */
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const srcDir = resolve(here, "..", "src");

const PUBLIC_PATH = /^\/(market|public|legal|store\/)/;
const NAMES_POLICY = /cache-control|cachePublic\w*\(|privateAnswer\(|streamVideo\(/i;
const READS_IDENTITY = [
  /\b(require|optional)\w*(Shopper|Customer|Actor)\w*\(/,
  /(shopper|customer)(Party|Token)\(/,
  /cartOf\(|guestCartToken\(/,
];

function sourceFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return path.endsWith(".ts") ? [path] : [];
  });
}

/** The text of the `app.get(` call that opens at `start`, up to its closing paren. */
function callText(source, start) {
  let depth = 0;
  let quote = null;
  for (let index = start; index < source.length; index += 1) {
    const char = source[index];
    if (quote) {
      if (char === "\\") index += 1;
      else if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'" || char === "`") quote = char;
    else if (char === "(") depth += 1;
    else if (char === ")" && --depth === 0) return source.slice(start, index + 1);
  }
  return source.slice(start);
}

function undecidedPublicReads(files = sourceFiles(srcDir)) {
  const found = [];
  for (const file of files) {
    const source = readFileSync(file, "utf8");
    for (const match of source.matchAll(/app\.get\(\s*"([^"]+)"/g)) {
      const path = match[1];
      if (!PUBLIC_PATH.test(path)) continue;
      const call = callText(source, match.index + "app.get".length);
      if (NAMES_POLICY.test(call) || READS_IDENTITY.some((reader) => reader.test(call))) continue;
      found.push(`GET ${path}  (${relative(srcDir, file)})`);
    }
  }
  return found;
}

const undecided = undecidedPublicReads();
if (undecided.length > 0) {
  console.error(
    `public-read-cache: ${undecided.length} public GET route(s) name no cache policy and read no identity:\n` +
      undecided.map((line) => `  - ${line}`).join("\n") +
      "\nCall cachePublicStorefront(response) (or set cache-control yourself) once the answer is the same for every visitor."
  );
  process.exit(1);
}
console.log(JSON.stringify({ suite: "public-read-cache", status: "passed", undecided: 0 }));
