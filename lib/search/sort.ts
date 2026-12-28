import type { SearchSort } from "./types";

/** Reads a sort order from the URL. The default is best match for searches, else newest first. */
export function parseSort(raw: string | null | undefined, search: string | undefined): SearchSort {
  if (raw === "recently_added" || raw === "recently_cooked" || raw === "alphabetical") return raw;
  return search?.trim() ? "relevance" : "recently_added";
}
