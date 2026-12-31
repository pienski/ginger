import assert from "node:assert/strict";
import { test } from "node:test";
import { parseProtein, parseProteinFilters, proteinFilterOptions, proteinsFor } from "./protein";

test("reads a protein from a request", () => {
  assert.equal(parseProtein("tofu"), "tofu");
  assert.equal(parseProtein(null), null);
  assert.equal(parseProtein(""), null);
  for (const bad of ["vegetarian", "Tofu", 1, ["tofu"], {}, undefined]) {
    assert.equal(parseProtein(bad), undefined, JSON.stringify(bad));
  }
});

test("reads filters from the URL", () => {
  assert.deepEqual(parseProteinFilters("fish, vegetarian,bogus,fish"), ["vegetarian", "fish"]);
  assert.deepEqual(parseProteinFilters(null), []);
  assert.deepEqual(parseProteinFilters(""), []);
});

test("vegetarian stands for everything but meat, poultry and fish", () => {
  assert.deepEqual(proteinsFor([]), []);
  assert.deepEqual(proteinsFor(["vegetarian"]), ["tofu", "legumes", "eggs", "dairy"]);
  assert.deepEqual(proteinsFor(["vegetarian", "fish", "tofu"]), ["fish", "tofu", "legumes", "eggs", "dairy"]);
});

test("offers only filters that lead somewhere", () => {
  const byTag = { Obiad: ["tofu" as const, "meat" as const], Kolacja: ["fish" as const, "tofu" as const] };
  assert.deepEqual(proteinFilterOptions(byTag, ["Obiad"]), ["vegetarian", "meat", "tofu"]);
  assert.deepEqual(proteinFilterOptions(byTag, ["Obiad", "Kolacja"]), ["vegetarian", "tofu"]);
  assert.deepEqual(proteinFilterOptions(byTag, []), ["vegetarian", "meat", "fish", "tofu"]);
  assert.deepEqual(proteinFilterOptions(byTag, ["Dodatki"]), []);
  assert.deepEqual(proteinFilterOptions({ Obiad: ["meat"] }, ["Obiad"]), ["meat"]);
});
