import assert from "node:assert/strict";
import { test } from "node:test";
import { pickDish, placeholderPhoto, placeholderSvg, type Dish } from "./placeholder";

const byTitle = (title: string, tags: string[] = []) => pickDish({ title, tags, main_protein: null });

test("the main protein decides the dish", () => {
  assert.equal(pickDish({ title: "Zupa rybna", tags: [], main_protein: "fish" }), "fish");
  assert.equal(pickDish({ title: "Mapo", tags: [], main_protein: "tofu" }), "tofu");
});

test("without a protein, words decide", () => {
  const expected: Record<string, Dish> = {
    "Szarlotka babci": "pie",
    "Krem z dyni": "soup",
    "ŻUREK": "soup",
    "Dżem truskawkowy": "jar",
    "Sałatka grecka": "salad",
    "Makaron w sosie pomidorowym": "pasta",
    "Sos do makaronu": "jar",
    "Tomato soup": "soup",
  };
  for (const [title, dish] of Object.entries(expected)) assert.equal(byTitle(title), dish, title);
  assert.equal(byTitle("Królewski", ["Obiad", "Ciasta"]), "cake");
});

test("words that only look alike do not count", () => {
  for (const title of ["Pierogi z kapustą", "Pieczone ziemniaki", "Tortilla", "Kremowe risotto", "Jambalaya", ""]) {
    assert.equal(byTitle(title), "cloche", title);
  }
});

test("the same recipe always gets the same picture, others differ", () => {
  assert.equal(placeholderSvg("abc", "pie"), placeholderSvg("abc", "pie"));
  const pictures = Array.from({ length: 50 }, (_, i) => placeholderSvg(`recipe-${i}`, "soup"));
  assert.ok(new Set(pictures).size >= 48);
});

test("renaming a recipe keeps its picture", () => {
  const recipe = { id: "abc", title: "Zupa", tags: [], main_protein: null };
  assert.equal(placeholderPhoto(recipe), placeholderPhoto({ ...recipe, title: "Zupa pomidorowa" }));
});

test("every pixel is painted and the picture stays small", () => {
  const dishes: Dish[] = ["fish", "steak", "drumstick", "eggs", "tofu", "beans", "cheese", "soup", "salad", "pasta", "cake", "pie", "jar", "cloche"];
  for (const dish of dishes) {
    for (let i = 0; i < 20; i++) {
      const uri = placeholderPhoto({ id: `${dish}-${i}`, title: "", tags: [], main_protein: null });
      assert.ok(!/["#<>]/.test(uri.slice(5)));
      const svg = placeholderSvg(`${dish}-${i}`, dish);
      assert.ok(!/null|undefined|NaN/.test(svg), dish);
      assert.ok(svg.length < 12_000, `${dish}: ${svg.length}`);
    }
  }
});
