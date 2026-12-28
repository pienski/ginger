// Browser side of recipe search. The index is downloaded once, when the user first turns
// to a search box; after that, typing does not involve the server.

import { getRecipes } from "@/lib/actions/recipes";
import { buildSearchIndex, searchRecipes, type SearchIndex } from "./engine";
import type { RecipePage, RecipeQuery, SearchDoc } from "./types";

const FRESH_MS = 60_000;

let current: { index: SearchIndex; etag: string | null; checkedAt: number } | null = null;
let pending: Promise<SearchIndex> | null = null;
let generation = 0; // raised by invalidateSearchIndex, so a download in progress is not kept

function download(): Promise<SearchIndex> {
  if (pending) return pending;
  const startedIn = generation;

  const request = (async () => {
    // The browser revalidates its cached copy by itself (ETag).
    const res = await fetch("/api/recipes/search-index");
    if (!res.ok) throw new Error(`Search index: HTTP ${res.status}`);
    const etag = res.headers.get("etag");
    const index =
      current && etag && current.etag === etag
        ? current.index
        : buildSearchIndex((await res.json()) as SearchDoc[]);
    if (startedIn === generation) current = { index, etag, checkedAt: Date.now() };
    return index;
  })().finally(() => {
    if (pending === request) pending = null;
  });
  pending = request;
  return request;
}

/** The index, from memory if possible. An older copy is used while a newer one loads. */
async function getSearchIndex(): Promise<SearchIndex> {
  if (!current) return download();
  if (Date.now() - current.checkedAt > FRESH_MS) download().catch(() => {});
  return current.index;
}

/** Call when a search is likely (e.g. the box gets focus), so the index is there in time. */
export function warmSearchIndex(): void {
  getSearchIndex().catch(() => {}); // queryRecipes() falls back to the server
}

/** Call after the user changes recipes: their next search must reflect it. */
export function invalidateSearchIndex(): void {
  generation++;
  current = null;
  pending = null;
}

/** A page of recipes: searches run here in the browser, plain browsing on the server. */
export async function queryRecipes(query: RecipeQuery): Promise<RecipePage> {
  if (query.search?.trim()) {
    let index: SearchIndex | null = null;
    try {
      index = await getSearchIndex();
    } catch (err) {
      console.error("Searching on the server instead:", err);
    }
    if (index) return searchRecipes(index, query);
  }
  return getRecipes(query);
}
