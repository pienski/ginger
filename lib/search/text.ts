// Text handling for recipe search: Polish and English, forgiving about diacritics,
// word endings and typos.

const foldCache = new Map<string, string>();

/** One lowercase character without its diacritic (ś → s, ł → l). Always one character. */
function foldChar(c: string): string {
  let folded = foldCache.get(c);
  if (folded === undefined) {
    folded = c === "ł" ? "l" : c === "ø" ? "o" : c.normalize("NFD")[0];
    foldCache.set(c, folded);
  }
  return folded;
}

export function fold(word: string): string {
  let out = "";
  for (let i = 0; i < word.length; i++) out += foldChar(word[i]);
  return out;
}

export interface Token {
  raw: string; // lowercase, diacritics kept
  start: number;
  end: number;
}

const WORD = /[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu;

/** Splits text into words. Offsets refer to `text`, which must be NFC (see cleanText). */
export function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  for (const m of text.matchAll(WORD)) {
    tokens.push({
      raw: m[0].toLowerCase().replace(/['’]/g, ""),
      start: m.index,
      end: m.index + m[0].length,
    });
  }
  return tokens;
}

/** Recipe text may contain Markdown: keep what the reader sees, on one line. */
export function cleanText(text: string): string {
  return text
    .normalize("NFC")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[*_`#>~]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Inflectional endings, without diacritics, longest first.
const ENDINGS = [
  "iego", "iemu", "iami", "iach",
  "ami", "ach", "ych", "ich", "ymi", "imi", "ego", "emu", "owi", "iem", "ies", "ing",
  "em", "om", "ow", "ie", "ia", "ej", "ym", "im", "es", "ed",
  "a", "e", "i", "o", "u", "y", "s",
];
const MIN_STEM = 3;

/**
 * Crude stem of a folded word: strips endings until none is left. It only has to be
 * consistent between a query and the recipes, not linguistically right.
 */
export function stem(folded: string): string {
  let s = folded;
  for (;;) {
    const ending = ENDINGS.find((e) => s.length - e.length >= MIN_STEM && s.endsWith(e));
    if (!ending) break;
    s = s.slice(0, -ending.length);
  }
  // Fleeting "e": czosnek/czosnku, jajek/jajka, truskawek/truskawki.
  if (s.length > MIN_STEM + 1 && s.endsWith("ek")) s = s.slice(0, -2) + "k";
  return s;
}

/**
 * Whether a word fits the diacritics that were typed. Plain letters match anything, so
 * "losos" finds "łosoś", but "mąka" must not find "makaron". Two allowances for Polish
 * inflection: ó may become o (miód/miodu), and the last typed letter may change
 * (łosoś/łososia).
 */
export function accentsFit(query: string, word: string, length: number): boolean {
  const n = Math.min(length, query.length - 1, word.length);
  for (let i = 0; i < n; i++) {
    const q = query[i];
    if (q !== word[i] && q !== "ó" && foldChar(q) !== q) return false;
  }
  return true;
}

/** Edit distance (with swapped neighbours as one edit), or max + 1 when above `max`. */
export function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let beforePrev: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let d = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d = Math.min(d, beforePrev[j - 2] + 1);
      }
      row.push(d);
      best = Math.min(best, d);
    }
    if (best > max) return max + 1;
    beforePrev = prev;
    prev = row;
  }
  return prev[b.length];
}
