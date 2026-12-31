// Recipe search. Pure functions over an in-memory index, so the same code (and ranking)
// runs in the browser and, for direct links and as a fallback, on the server.
//
// The index is a vocabulary: every distinct word with the places it occurs in. A query
// compares each typed word with the vocabulary once, instead of scanning all recipes.

import { isAvailableIn } from "../availability";
import { SYNONYM_GROUPS } from "./synonyms";
import { accentsFit, editDistance, fold, stem, tokenize } from "./text";
import type {
  MatchMode,
  RecipeCardData,
  RecipePage,
  RecipeQuery,
  SearchDoc,
  SearchMatch,
  SearchSort,
  Segment,
} from "./types";

type Field = "title" | "tags" | "ingredients" | "description" | "notes" | "directions";

const FIELD_WEIGHT: Record<Field, number> = {
  title: 10,
  tags: 6,
  ingredients: 5,
  description: 3,
  notes: 2,
  directions: 1.5,
};
// In running text short prefixes are mostly noise ("ser" → "serwować").
const PROSE: ReadonlySet<Field> = new Set<Field>(["description", "notes", "directions"]);

const MAX_QUERY_WORDS = 10;
const MAX_WORD_LENGTH = 40;
const MAX_INGREDIENTS_SHOWN = 3;
const SNIPPET_BEFORE = 35;
const SNIPPET_LENGTH = 110;

// Dropped from queries such as "makaron z kurkami", unless nothing else is left.
const STOP_WORDS = new Set(
  "z ze i w we na do od po o a lub albo oraz dla the and or of with in on for to an".split(" "),
);

interface Word {
  raw: string;
  folded: string;
  stem: string;
  places: { doc: number; field: Field }[];
}

export interface SearchIndex {
  docs: SearchDoc[];
  words: Word[];
  titles: { folded: string; wordCount: number }[]; // same order as docs
}

export function buildSearchIndex(docs: SearchDoc[]): SearchIndex {
  const words = new Map<string, Word>();

  docs.forEach((doc, docIndex) => {
    const fields: [Field, string[]][] = [
      ["title", [doc.title]],
      ["tags", doc.tags],
      ["ingredients", doc.ingredients],
      ["description", doc.description ? [doc.description] : []],
      ["notes", doc.notes ? [doc.notes] : []],
      ["directions", doc.directions],
    ];
    for (const [field, texts] of fields) {
      const unique = new Set(texts.flatMap((text) => tokenize(text).map((t) => t.raw)));
      for (const raw of unique) {
        let word = words.get(raw);
        if (!word) {
          const folded = fold(raw);
          word = { raw, folded, stem: stem(folded), places: [] };
          words.set(raw, word);
        }
        word.places.push({ doc: docIndex, field });
      }
    }
  });

  return {
    docs,
    words: [...words.values()],
    titles: docs.map((doc) => {
      const tokens = tokenize(doc.title);
      return { folded: tokens.map((t) => fold(t.raw)).join(" "), wordCount: tokens.length || 1 };
    }),
  };
}

// ---- Matching one typed word against one word of the vocabulary ----

interface QueryWord {
  raw: string;
  folded: string;
  stem: string;
  isLast: boolean; // may still be half-typed
  synonyms: { raw: string; stem: string }[];
}

const synonymGroups = SYNONYM_GROUPS.map((group) =>
  group.map((raw) => ({ raw, stem: stem(fold(raw)) })),
);

const sameWord = (a: { raw: string; stem: string }, b: { raw: string; stem: string }) =>
  a.stem === b.stem && accentsFit(a.raw, b.raw, a.stem.length);

function parseQuery(search: string): QueryWord[] {
  const all = [...new Set(tokenize(search.normalize("NFC")).map((t) => t.raw.slice(0, MAX_WORD_LENGTH)))];
  const meaningful = all.filter((raw) => !STOP_WORDS.has(raw));
  const kept = (meaningful.length > 0 ? meaningful : all).slice(0, MAX_QUERY_WORDS);

  return kept.map((raw, i) => {
    const folded = fold(raw);
    const word = { raw, stem: stem(folded) };
    return {
      ...word,
      folded,
      isLast: i === kept.length - 1,
      synonyms: synonymGroups
        .filter((group) => group.some((entry) => sameWord(word, entry)))
        .flat()
        .filter((entry) => entry.stem !== word.stem),
    };
  });
}

/** How well `w` matches `q`, 0 to 1. `prose` is the value to use in running text. */
function matchWord(q: QueryWord, w: Word, lenient: boolean): { quality: number; prose: number } | null {
  const same = (quality: number) => ({ quality, prose: quality });

  if (w.raw === q.raw) return same(1);

  if (w.folded.startsWith(q.folded) && (lenient || accentsFit(q.raw, w.raw, q.folded.length))) {
    const rest = w.folded.length - q.folded.length;
    if (rest === 0) return same(0.97);
    const inflected = rest <= 3 && q.folded.length >= 3;
    if (q.isLast || inflected || lenient) {
      const quality = 0.5 + 0.4 * (q.folded.length / w.folded.length);
      return { quality, prose: inflected || q.folded.length >= 4 ? quality : 0 };
    }
  }

  if (w.stem === q.stem && (lenient || accentsFit(q.raw, w.raw, q.stem.length))) return same(0.85);

  if (q.synonyms.some((s) => sameWord(s, w))) return same(0.65);

  // Part of a compound: "milk" in "buttermilk".
  if (q.folded.length >= 4 && w.folded.includes(q.folded) && (lenient || accentsFit(q.raw, w.raw.slice(w.folded.indexOf(q.folded)), q.folded.length))) {
    return { quality: 0.35, prose: 0 };
  }

  if (lenient) {
    const quality = typoQuality(q.folded, w.folded);
    if (quality > 0) return same(quality);
  }
  return null;
}

function typoQuality(q: string, w: string): number {
  if (q.length < 4 || w.length < 3 || q[0] !== w[0]) return 0;
  const max = q.length >= 8 ? 2 : 1;
  let distance = editDistance(q, w, max);
  // A typo in a word that is not finished yet, or has another ending.
  if (distance > max && q.length >= 5 && w.length > q.length) {
    distance = editDistance(q, w.slice(0, q.length), 1) <= 1 ? max : max + 1;
  }
  return distance > max ? 0 : 0.55 - 0.15 * distance;
}

// ---- Running a query ----

interface Hit {
  doc: number;
  score: number;
}

type Matched = Map<string, number>; // vocabulary word → bitmask of the typed words it matches

function findHits(index: SearchIndex, query: QueryWord[], lenient: boolean) {
  const matched: Matched = new Map();
  const best = query.map(() => new Map<number, number>()); // per typed word: doc → score

  query.forEach((q, i) => {
    for (const w of index.words) {
      const match = matchWord(q, w, lenient);
      if (!match) continue;
      matched.set(w.raw, (matched.get(w.raw) ?? 0) | (1 << i));
      for (const { doc, field } of w.places) {
        const score = (PROSE.has(field) ? match.prose : match.quality) * FIELD_WEIGHT[field];
        if (score > (best[i].get(doc) ?? 0)) best[i].set(doc, score);
      }
    }
  });

  const hits = new Map<number, { score: number; found: number }>();
  for (const scores of best) {
    for (const [doc, score] of scores) {
      const hit = hits.get(doc) ?? { score: 0, found: 0 };
      hit.score += score;
      hit.found++;
      hits.set(doc, hit);
    }
  }

  const phrase = query.map((q) => q.folded).join(" ");
  for (const [doc, hit] of hits) {
    const title = index.titles[doc];
    const at = ` ${title.folded}`.indexOf(` ${phrase}`);
    if (at === 0) hit.score += 4;
    else if (at > 0) hit.score += 2;
    hit.score += 1 / title.wordCount; // prefer the shorter of two equally good titles
  }
  return { hits, matched };
}

function runQuery(index: SearchIndex, query: QueryWord[]) {
  const withAll = (hits: Map<number, { score: number; found: number }>, atLeast: number): Hit[] =>
    [...hits]
      .filter(([, hit]) => hit.found >= atLeast)
      .map(([doc, hit]) => ({ doc, score: hit.score }));

  const strict = findHits(index, query, false);
  let hits = withAll(strict.hits, query.length);
  if (hits.length > 0) return { hits, matched: strict.matched, mode: "exact" as MatchMode };

  const lenient = findHits(index, query, true);
  hits = withAll(lenient.hits, query.length);
  if (hits.length > 0) return { hits, matched: lenient.matched, mode: "similar" as MatchMode };

  // Prefer recipes that miss only one word over those that share just one.
  let most = 0;
  for (const hit of lenient.hits.values()) most = Math.max(most, hit.found);
  return {
    hits: most > 0 ? withAll(lenient.hits, most) : [],
    matched: lenient.matched,
    mode: (query.length > 1 ? "partial" : "similar") as MatchMode,
  };
}

const collator = new Intl.Collator("pl", { sensitivity: "base", numeric: true });
const time = (date: Date | string) => new Date(date).getTime();

function compareDocs(sortBy: SearchSort, a: SearchDoc, b: SearchDoc): number {
  if (sortBy === "alphabetical") return collator.compare(a.title, b.title);
  if (sortBy === "recently_cooked" && a.last_cooked_at !== b.last_cooked_at) {
    return (a.last_cooked_at ?? "") < (b.last_cooked_at ?? "") ? 1 : -1;
  }
  return time(b.created_at) - time(a.created_at) || (a.id < b.id ? -1 : 1);
}

export function searchRecipes(
  index: SearchIndex,
  {
    search = "",
    tags = [],
    sortBy = "relevance",
    includeOtherFamilies = true,
    availableIn,
    proteins = [],
    limit = 15,
    offset = 0,
  }: RecipeQuery,
): RecipePage {
  const query = parseQuery(search);
  const { hits, matched, mode } =
    query.length > 0
      ? runQuery(index, query)
      : { hits: [], matched: new Map() as Matched, mode: "exact" as MatchMode };

  const filtered = hits.filter(({ doc }) => {
    const recipe = index.docs[doc];
    return (
      (includeOtherFamilies || recipe.own) &&
      (availableIn === undefined || isAvailableIn(recipe.available_months, availableIn)) &&
      (proteins.length === 0 ||
        (recipe.main_protein !== null && proteins.includes(recipe.main_protein))) &&
      tags.every((tag) => recipe.tags.includes(tag))
    );
  });
  filtered.sort(
    (a, b) =>
      (sortBy === "relevance" ? b.score - a.score : 0) ||
      compareDocs(sortBy, index.docs[a.doc], index.docs[b.doc]),
  );

  return {
    recipes: filtered
      .slice(offset, offset + limit)
      .map(({ doc }) => toCard(index.docs[doc], explain(index.docs[doc], matched))),
    hasMore: filtered.length > offset + limit,
    searchInfo: { total: filtered.length, totalUnfiltered: hits.length, mode },
  };
}

function toCard(doc: SearchDoc, match: SearchMatch): RecipeCardData {
  return {
    id: doc.id,
    title: doc.title,
    photo_url: doc.photo_url,
    photo_position: doc.photo_position,
    tags: doc.tags,
    servings: doc.servings,
    available_months: doc.available_months,
    main_protein: doc.main_protein,
    created_at: doc.created_at,
    updated_at: doc.updated_at,
    last_cooked_at: doc.last_cooked_at,
    family: doc.family,
    match,
  };
}

// ---- Showing why a recipe matched ----

function highlight(text: string, matched: Matched, from = 0, to = text.length) {
  const segments: Segment[] = [];
  let mask = 0;
  let pos = from;
  for (const token of tokenize(text)) {
    if (token.start < from || token.end > to) continue;
    const bits = matched.get(token.raw);
    if (!bits) continue;
    mask |= bits;
    if (token.start > pos) segments.push({ text: text.slice(pos, token.start), hit: false });
    segments.push({ text: text.slice(token.start, token.end), hit: true });
    pos = token.end;
  }
  if (pos < to) segments.push({ text: text.slice(pos, to), hit: false });
  return { segments, mask };
}

/** Explains the match beyond what the title and tags already show. */
function explain(doc: SearchDoc, matched: Matched): SearchMatch {
  const title = highlight(doc.title, matched);
  let shown = title.mask;
  for (const tag of doc.tags) shown |= highlight(tag, matched).mask;

  const ingredients = [...new Set(doc.ingredients)]
    .map((name) => highlight(name, matched))
    .filter(({ mask }) => (mask & ~shown) !== 0);
  for (const { mask } of ingredients) shown |= mask;

  let snippet: SearchMatch["snippet"] = null;
  const prose = [
    ...(doc.description ? [{ field: "description" as const, text: doc.description }] : []),
    ...(doc.notes ? [{ field: "notes" as const, text: doc.notes }] : []),
    ...doc.directions.map((text) => ({ field: "directions" as const, text })),
  ];
  for (const { field, text } of prose) {
    const first = tokenize(text).find((t) => ((matched.get(t.raw) ?? 0) & ~shown) !== 0);
    if (first) {
      snippet = { field, segments: cutSnippet(text, first.start, matched) };
      break;
    }
  }

  return {
    title: title.segments,
    ingredients: ingredients.slice(0, MAX_INGREDIENTS_SHOWN).map((i) => i.segments),
    moreIngredients: Math.max(0, ingredients.length - MAX_INGREDIENTS_SHOWN),
    snippet,
  };
}

function cutSnippet(text: string, at: number, matched: Matched): Segment[] {
  let from = Math.max(0, at - SNIPPET_BEFORE);
  if (from > 0) from = Math.min(at, text.indexOf(" ", from) + 1);
  let to = Math.min(text.length, from + SNIPPET_LENGTH);
  if (to < text.length) to = Math.max(text.lastIndexOf(" ", to), at + 1);

  const { segments } = highlight(text, matched, from, to);
  if (from > 0) segments.unshift({ text: "…", hit: false });
  if (to < text.length) segments.push({ text: "…", hit: false });
  return segments;
}
