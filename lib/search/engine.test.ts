import assert from "node:assert/strict";
import { test } from "node:test";
import { buildSearchIndex, searchRecipes } from "./engine";
import { cleanText, editDistance, stem } from "./text";
import type { RecipeQuery, SearchDoc, Segment } from "./types";

const doc = (id: string, title: string, rest: Partial<SearchDoc> = {}): SearchDoc => ({
  id,
  title,
  photo_url: null,
  photo_position: null,
  tags: [],
  servings: 2,
  available_months: [],
  main_protein: null,
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
  last_cooked_at: null,
  family: { name: "Test" },
  own: true,
  description: null,
  ingredients: [],
  directions: [],
  notes: null,
  ...rest,
});

const index = buildSearchIndex([
  doc("salmon", "Łosoś w glazurze miso", { tags: ["Obiad"], ingredients: ["filet z łososia", "pasta miso", "miód"], main_protein: "fish" }),
  doc("chicken", "Fajitas z kurczakiem", { tags: ["Obiad"], ingredients: ["pierś z kurczaka", "papryka", "ryż"], main_protein: "poultry" }),
  doc("baked", "Baked chicken", { own: false, ingredients: ["chicken thighs", "garlic", "rice"] }),
  doc("pasta", "Makaron z kurkami", { tags: ["Obiad"], ingredients: ["makaron", "kurki", "czosnek"], last_cooked_at: "2026-02-01", available_months: [6, 7, 8, 9, 10] }),
  doc("pancakes", "Naleśniki", {
    tags: ["Śniadanie"],
    ingredients: ["mąka pszenna", "jajka", "mleko"],
    directions: ["Wymieszać i odstawić na godzinę do lodówki.", "Smażyć na rozgrzanej patelni."],
    notes: "Można dodać odrobinę kurkumy.",
    created_at: "2026-03-01T00:00:00.000Z",
  }),
  doc("cookies", "Oat cookies", { ingredients: ["butter", "flour", "eggs"], notes: "Serve with buttermilk." }),
]);

const run = (search: string, query: RecipeQuery = {}) => searchRecipes(index, { search, ...query });
const ids = (search: string, query?: RecipeQuery) => run(search, query).recipes.map((r) => r.id);
const hits = (segments: Segment[]) => segments.filter((s) => s.hit).map((s) => s.text);

test("finds titles, ingredients, directions, notes and tags", () => {
  assert.deepEqual(ids("fajitas"), ["chicken"]);
  assert.deepEqual(ids("papryka"), ["chicken"]);
  assert.deepEqual(ids("patelni"), ["pancakes"]);
  assert.deepEqual(ids("buttermilk"), ["cookies"]);
  assert.deepEqual(ids("śniadanie"), ["pancakes"]);
});

test("ranks a title above an ingredient", () => {
  assert.equal(ids("makaron")[0], "pasta");
  assert.equal(ids("miso")[0], "salmon");
});

test("Polish letters are optional, but respected when typed", () => {
  assert.deepEqual(ids("losos"), ["salmon"]);
  assert.deepEqual(ids("łosoś"), ["salmon"]);
  assert.ok(ids("maka").includes("pasta"));
  assert.ok(!ids("mąka").includes("pasta"));
  assert.ok(ids("mąka").includes("pancakes"));
});

test("matches other word endings", () => {
  for (const form of ["kurczak", "kurczaka", "kurczakiem"]) assert.ok(ids(form).includes("chicken"), form);
  assert.equal(stem("czosnek"), stem("czosnku"));
  assert.equal(stem("jajek"), stem("jajka"));
  assert.equal(stem("truskawek"), stem("truskawkami"));
  assert.equal(stem("tomato"), stem("tomatoes"));
  assert.equal(stem("berry"), stem("berries"));
});

test("finds Polish recipes in English and the other way round", () => {
  assert.deepEqual(ids("chicken"), ["baked", "chicken"]);
  assert.deepEqual(ids("kurczak"), ["chicken", "baked"]);
  assert.ok(ids("jajko").includes("cookies"));
});

test("needs every word, and ignores filler words", () => {
  assert.deepEqual(ids("kurczak ryż").sort(), ["baked", "chicken"]);
  assert.deepEqual(ids("kurczak, papryka"), ["chicken"]);
  assert.deepEqual(ids("makaron z kurkami"), ["pasta"]);
});

test("tolerates typos only when nothing matches as typed", () => {
  const typo = run("kurczka");
  assert.equal(typo.searchInfo?.mode, "similar");
  assert.equal(typo.recipes[0].id, "chicken");
  assert.equal(run("kurczak").searchInfo?.mode, "exact");
});

test("falls back to some of the words", () => {
  const partial = run("naleśniki rabarbar");
  assert.equal(partial.searchInfo?.mode, "partial");
  assert.deepEqual(partial.recipes.map((r) => r.id), ["pancakes"]);
});

test("odd input finds nothing and does not throw", () => {
  for (const search of ["", "   ", "!!!", "xyzzyq", "%_", "(", "🍕"]) {
    assert.equal(run(search).recipes.length, 0, JSON.stringify(search));
  }
  run("a ".repeat(5000) + "x".repeat(5000));
});

test("filters, and reports what they hide", () => {
  const own = run("chicken", { includeOtherFamilies: false });
  assert.deepEqual(own.recipes.map((r) => r.id), ["chicken"]);
  assert.deepEqual(own.searchInfo, { total: 1, totalUnfiltered: 2, mode: "exact" });
  assert.deepEqual(ids("kurczak", { tags: ["Śniadanie"] }), []);
});

test("filters by month", () => {
  assert.deepEqual(ids("makaron", { availableIn: 7 }), ["pasta"]);
  const winter = run("makaron", { availableIn: 1 });
  assert.deepEqual(winter.recipes, []);
  assert.equal(winter.searchInfo?.totalUnfiltered, 1);
  assert.ok(ids("kurczak", { availableIn: 1 }).includes("chicken")); // all year
});

test("filters by main protein", () => {
  assert.deepEqual(ids("obiad", { proteins: ["fish"] }), ["salmon"]);
  assert.deepEqual(ids("obiad", { proteins: ["fish", "poultry"] }).sort(), ["chicken", "salmon"]);
  assert.deepEqual(ids("obiad", { proteins: ["tofu"] }), []);
  assert.ok(ids("obiad", { proteins: [] }).includes("pasta")); // no filter, so none is fine
  assert.equal(run("losos").recipes[0].main_protein, "fish");
});

test("sorts and pages", () => {
  assert.equal(ids("maka", { sortBy: "recently_added" })[0], "pancakes");
  assert.equal(ids("maka", { sortBy: "recently_cooked" })[0], "pasta");
  const all = ids("z", { limit: 50 });
  const first = run("z", { limit: 1 });
  const rest = run("z", { limit: 50, offset: 1 });
  assert.equal(first.hasMore, all.length > 1);
  assert.equal(rest.hasMore, false);
  assert.deepEqual([...first.recipes, ...rest.recipes].map((r) => r.id), all);
});

test("explains matches the title does not show", () => {
  const [salmon] = run("losos").recipes;
  assert.deepEqual(hits(salmon.match!.title), ["Łosoś"]);
  assert.deepEqual(salmon.match!.ingredients, []);

  const [pancakes] = run("mleko lodówki").recipes;
  assert.deepEqual(pancakes.match!.ingredients.map(hits), [["mleko"]]);
  assert.equal(pancakes.match!.snippet?.field, "directions");
  assert.deepEqual(hits(pancakes.match!.snippet!.segments), ["lodówki"]);
});

test("result cards do not carry the searchable text", () => {
  const [card] = run("mleko").recipes;
  for (const key of ["directions", "ingredients", "notes", "own"]) assert.ok(!(key in card), key);
});

test("helpers", () => {
  assert.equal(cleanText("See [Dressing](https://x.y/z) **now**\nhttps://a.b"), "See Dressing now");
  assert.equal(editDistance("kurczka", "kurczak", 1), 1);
  assert.equal(editDistance("abc", "xyz", 1), 2);
});
