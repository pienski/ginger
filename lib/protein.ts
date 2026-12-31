// The main protein source of a dish (recipes.main_protein): one value, or null when it has
// none (jam, dressing) or nobody has set it yet.

/** In the order they are shown. */
export const PROTEINS = ["meat", "poultry", "fish", "tofu", "legumes", "eggs", "dairy"] as const;
export type Protein = (typeof PROTEINS)[number];

/** What recipes can be filtered by. "vegetarian" stands for several proteins. */
export type ProteinFilter = Protein | "vegetarian";

export const PROTEIN_LABELS: Record<ProteinFilter, string> = {
  vegetarian: "Vegetarian",
  meat: "Meat",
  poultry: "Poultry",
  fish: "Fish",
  tofu: "Tofu",
  legumes: "Legumes",
  eggs: "Eggs",
  dairy: "Dairy",
};

const VEGETARIAN: readonly Protein[] = ["tofu", "legumes", "eggs", "dairy"];
const FILTERS: readonly ProteinFilter[] = ["vegetarian", ...PROTEINS];

const isProtein = (value: unknown): value is Protein => PROTEINS.includes(value as Protein);

/** Protein from a request body: null if there is none, undefined if it is not valid. */
export function parseProtein(input: unknown): Protein | null | undefined {
  if (input === null || input === "") return null;
  return isProtein(input) ? input : undefined;
}

/** Filters from the URL, e.g. "vegetarian,fish". Unknown ones are ignored. */
export function parseProteinFilters(raw: string | null | undefined): ProteinFilter[] {
  const names = new Set((raw ?? "").split(",").map((name) => name.trim()));
  return FILTERS.filter((filter) => names.has(filter));
}

/** The proteins that pass the filters; a recipe needs any one of them. */
export function proteinsFor(filters: ProteinFilter[]): Protein[] {
  return PROTEINS.filter(
    (protein) =>
      filters.includes(protein) || (filters.includes("vegetarian") && VEGETARIAN.includes(protein)),
  );
}

/** Which proteins occur among the recipes with a tag. */
export type ProteinsByTag = Record<string, Protein[]>;

/** The filters worth offering for recipes with these tags (no tags = any recipe). */
export function proteinFilterOptions(byTag: ProteinsByTag, tags: string[]): ProteinFilter[] {
  const present = tags.length > 0 ? tags.map((tag) => byTag[tag] ?? []) : [Object.values(byTag).flat()];
  const proteins = PROTEINS.filter((protein) => present.every((list) => list.includes(protein)));
  return proteins.some((protein) => VEGETARIAN.includes(protein))
    ? ["vegetarian", ...proteins]
    : proteins;
}
