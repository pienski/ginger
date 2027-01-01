import assert from "node:assert/strict";
import { test } from "node:test";
import type { Ingredient } from "../db/schema";
import {
  buildGroceryItems,
  buildGroceryMarkdown,
  describeQuantity,
  mergeIngredients,
  type GroceryLine,
  type GroceryProduct,
} from "./grocery";

const ing = (name: string, amount = 0, unit: string | null = null, metric?: number): Ingredient => ({
  name,
  amount,
  unit,
  metric_amount: metric ?? null,
  metric_unit: "g",
});
const merge = (...ingredients: Ingredient[]) =>
  mergeIngredients([{ baseServings: 2, servings: 2, ingredients }]).map(
    (l) => `${l.name} | ${describeQuantity(l)}`,
  );
const line = (name: string, amount = 1): GroceryLine => ({
  name,
  amount,
  unit: null,
  metricAmount: null,
  metricUnit: null,
});
const product = (
  name: string,
  unit: GroceryProduct["unit"],
  sources: [number, number][],
  pantry = false,
): GroceryProduct => ({
  name,
  unit,
  pantry,
  sources: sources.map(([line, amount]) => ({ line, amount })),
});
const quantity = (unit: GroceryProduct["unit"], amount: number) =>
  buildGroceryItems([line("x")], [product("x", unit, [[1, amount]])], [])[0].quantity;

test("scales ingredients and adds up identical ones", () => {
  const lines = mergeIngredients([
    { baseServings: 2, servings: 4, ingredients: [ing("Jajko", 1, "piece")] },
    { baseServings: 2, servings: 2, ingredients: [ing("jajko ", 3, "piece")] },
  ]);
  assert.equal(lines.length, 1);
  assert.equal(lines[0].amount, 5);
});

test("describes amounts for the LLM", () => {
  assert.deepEqual(merge(ing("mąka", 1, null, 500)), ["mąka | 500 g"]);
  assert.deepEqual(merge(ing("szalotki", 2, null, 50)), ["szalotki | 2 (50 g)"]);
  assert.deepEqual(merge(ing("sól")), ["sól | "]);
  assert.deepEqual(merge(ing("[Dukkah](https://example.com/recipes/1)", 1, "tsp")), ["Dukkah | 1 tsp"]);
});

test("keeps lines with and without a metric amount apart", () => {
  assert.deepEqual(merge(ing("flour", 1, "cup", 120), ing("flour", 1, "cup")), [
    "flour | 1 cup (120 g)",
    "flour | 1 cup",
  ]);
});

test("adds up the lines of one product", () => {
  const lines = [line("eggs", 2), line("jajka", 3)];
  const items = buildGroceryItems(lines, [product("jajka", "szt.", [[1, 2], [2, 3]])], []);
  assert.deepEqual(items, [{ name: "jajka", quantity: "5 szt.", pantry: false }]);
});

test("keeps forgotten lines and drops made-up ones", () => {
  const lines = [line("jajka", 2), line("zimna woda"), line("tuna in water", 1)];
  const products = [product("jajka", "szt.", [[1, 2]]), product("chleb", "szt.", [[9, 1]])];
  assert.deepEqual(
    buildGroceryItems(lines, products, [2]).map((i) => i.name),
    ["jajka", "tuna in water"],
  );
  // Only water can be ignored.
  assert.equal(buildGroceryItems([line("ser")], [], [1]).length, 1);
});

test("rounds and declines quantities", () => {
  assert.equal(quantity("szt.", 1.33), "2 szt.");
  assert.equal(quantity("szt.", 2.0001), "2 szt.");
  assert.equal(quantity("szt.", 0.02), "1 szt.");
  assert.equal(quantity("ząbek", 2), "2 ząbki");
  assert.equal(quantity("ząbek", 5), "5 ząbków");
  assert.equal(quantity("ząbek", 12), "12 ząbków");
  assert.equal(quantity("ząbek", 22), "22 ząbki");
  assert.equal(quantity("łyżka", 1), "1 łyżka");
  assert.equal(quantity("łyżka", 1.5), "1½ łyżki");
  assert.equal(quantity("łyżeczka", 0.05), "¼ łyżeczki");
  assert.equal(quantity("g", 333.33), "333 g");
  assert.equal(quantity("g", 1500), "1,5 kg");
  assert.equal(quantity("ml", 1000), "1 l");
  assert.equal(quantity("g", 0), "");
});

test("lists pantry products at the end", () => {
  const items = [
    { name: "ryż", quantity: "", pantry: true },
    { name: "jajka", quantity: "5 szt.", pantry: false },
  ];
  assert.equal(
    buildGroceryMarkdown(items, { from: "2026-12-28", to: "2027-01-03", meals: 2 }),
    `## Lista zakupów
*28.12 – 3.01 · 2 posiłki*

- [ ] jajka – 5 szt.

## Sprawdź, czy masz w domu

- [ ] ryż
`,
  );
});
