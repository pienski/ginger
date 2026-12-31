import type { Protein } from "../protein";

export type SortOption = "recently_added" | "recently_cooked" | "alphabetical";
/** "relevance" only makes sense while searching, where it is the default. */
export type SearchSort = SortOption | "relevance";

/** The fields a recipe card needs. Dates are ISO strings once they have been through JSON. */
export interface RecipeCardData {
  id: string;
  title: string;
  photo_url: string | null;
  photo_position: string | null;
  tags: string[];
  servings: number;
  available_months: number[]; // empty = all year
  main_protein: Protein | null;
  created_at: Date | string;
  updated_at: Date | string;
  last_cooked_at: string | null; // 'YYYY-MM-DD', from the family's meal plan
  family: { name: string } | null;
  match?: SearchMatch; // only on search results
}

/** One recipe in the search index: its card plus the searchable text. */
export interface SearchDoc extends RecipeCardData {
  own: boolean; // belongs to the user's family
  description: string | null;
  ingredients: string[]; // names only
  directions: string[];
  notes: string | null;
}

/** Text split for highlighting. */
export type Segment = { text: string; hit: boolean };

/** Why a recipe was found. */
export interface SearchMatch {
  title: Segment[];
  ingredients: Segment[][]; // at most a few; see moreIngredients
  moreIngredients: number;
  snippet: { field: "description" | "directions" | "notes"; segments: Segment[] } | null;
}

/**
 * exact   = every word was found
 * similar = every word was found, but only by allowing for typos
 * partial = no recipe has all the words; these have some of them
 */
export type MatchMode = "exact" | "similar" | "partial";

export interface SearchInfo {
  total: number;
  totalUnfiltered: number; // hits before applying the filters (tags, protein, "only ours", "available now")
  mode: MatchMode;
}

export interface RecipePage {
  recipes: RecipeCardData[];
  hasMore: boolean;
  searchInfo: SearchInfo | null; // null when not searching
}

export interface RecipeQuery {
  search?: string;
  tags?: string[];
  sortBy?: SearchSort;
  includeOtherFamilies?: boolean;
  availableIn?: number; // month (1-12) in which the recipe can be prepared
  proteins?: Protein[]; // any of these; empty = no filter
  limit?: number;
  offset?: number;
}
