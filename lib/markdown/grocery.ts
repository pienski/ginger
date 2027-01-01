// Grocery list → Markdown, in Polish. Pure functions.
// The LLM (lib/llm/groceryList.ts) only decides which ingredient lines are the same
// product and converts their units. Sums, rounding and formatting happen here, and a line
// the LLM forgot is still put on the list.

import type { Ingredient } from "@/lib/db/schema";
import { formatAmount, formatMetricAmount } from "@/lib/utils";
import { scaleIngredient } from "./recipe";

export interface GroceryMeal {
  baseServings: number;
  servings: number;
  ingredients: Ingredient[];
}

/** An ingredient as written in the recipes, scaled to the planned servings. */
export interface GroceryLine {
  name: string;
  unit: string | null;
  amount: number; // 0 = not specified
  metricAmount: number | null;
  metricUnit: "g" | "ml" | null;
}

// Forms for 1, 2-4 and 5+.
const UNIT_FORMS = {
  g: ["g", "g", "g"],
  ml: ["ml", "ml", "ml"],
  "szt.": ["szt.", "szt.", "szt."],
  łyżeczka: ["łyżeczka", "łyżeczki", "łyżeczek"],
  łyżka: ["łyżka", "łyżki", "łyżek"],
  szklanka: ["szklanka", "szklanki", "szklanek"],
  ząbek: ["ząbek", "ząbki", "ząbków"],
  puszka: ["puszka", "puszki", "puszek"],
  słoik: ["słoik", "słoiki", "słoików"],
  opakowanie: ["opakowanie", "opakowania", "opakowań"],
  pęczek: ["pęczek", "pęczki", "pęczków"],
  garść: ["garść", "garście", "garści"],
  plaster: ["plaster", "plastry", "plastrów"],
  szczypta: ["szczypta", "szczypty", "szczypt"],
} as const;

export type GroceryUnit = keyof typeof UNIT_FORMS;
export const GROCERY_UNITS = Object.keys(UNIT_FORMS) as [GroceryUnit, ...GroceryUnit[]];

/** One product to buy, as returned by the LLM. `line` is a 1-based line number. */
export interface GroceryProduct {
  name: string;
  unit: GroceryUnit;
  pantry: boolean;
  sources: { line: number; amount: number }[];
}

export interface GroceryItem {
  name: string;
  quantity: string; // '' = not specified
  pantry: boolean;
}

/** Scales the meals' ingredients and adds up those written in exactly the same way. */
export function mergeIngredients(meals: GroceryMeal[]): GroceryLine[] {
  const lines = new Map<string, GroceryLine>();

  for (const meal of meals) {
    for (const ing of meal.ingredients) {
      const name = ing.name.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").trim(); // link → its text
      if (!name) continue;

      const unit = ing.unit?.trim() || null;
      const scaled = scaleIngredient(ing, meal.servings, meal.baseServings);
      const metricAmount = scaled.metricAmount || null;
      const metricUnit = metricAmount ? (ing.metric_unit ?? "g") : null;
      // "1, no unit, 500 g" is how recipes store plain "500 g".
      const amount = metricAmount && !unit && ing.amount === 1 ? 0 : scaled.amount;

      // Lines with and without a metric amount stay apart, or its sum would be too low.
      const key = [name.toLowerCase(), unit?.toLowerCase(), metricUnit, amount > 0].join("|");
      const existing = lines.get(key);
      if (existing) {
        existing.amount += amount;
        if (metricAmount) existing.metricAmount = (existing.metricAmount ?? 0) + metricAmount;
      } else {
        lines.set(key, { name, unit, amount, metricAmount, metricUnit });
      }
    }
  }

  return [...lines.values()];
}

const round = (n: number) => Math.round(n * 100) / 100;

/** e.g. "2 cup (240 g)"; empty when the recipe gives no amount. */
export function describeQuantity(line: GroceryLine): string {
  const metric = line.metricAmount ? `${round(line.metricAmount)} ${line.metricUnit}` : "";
  if (line.amount <= 0) return metric;
  const main = [round(line.amount), line.unit].filter(Boolean).join(" ");
  return metric ? `${main} (${metric})` : main;
}

function plural(n: number, [one, few, many]: readonly [string, string, string]): string {
  if (n === 1) return one;
  if (!Number.isInteger(n)) return few; // 1½ łyżki
  const teens = n % 100 >= 12 && n % 100 <= 14;
  return n % 10 >= 2 && n % 10 <= 4 && !teens ? few : many;
}

function formatQuantity(amount: number, unit: GroceryUnit): string {
  if (amount <= 0) return "";
  if (unit === "g" || unit === "ml") {
    return formatMetricAmount(Math.max(1, Math.round(amount)), unit)
      .replace(".", ",")
      .replace(/(\d)([a-zA-Z])/, "$1 $2")
      .replace("L", "l");
  }
  const isSpoonOrCup = unit === "łyżeczka" || unit === "łyżka" || unit === "szklanka";
  // Nobody sells half a can. The margin keeps 2.0000001 from becoming 3.
  const rounded = isSpoonOrCup
    ? Math.max(0.25, Math.round(amount * 4) / 4)
    : Math.max(1, Math.ceil(amount - 0.05));
  return `${formatAmount(rounded)} ${plural(rounded, UNIT_FORMS[unit])}`;
}

/** Adds up the products chosen by the LLM. `ignored` are line numbers not to buy (water). */
export function buildGroceryItems(
  lines: GroceryLine[],
  products: GroceryProduct[],
  ignored: number[],
): GroceryItem[] {
  const used = new Set<number>();
  const items: GroceryItem[] = [];

  for (const product of products) {
    const sources = product.sources.filter((s) => lines[s.line - 1]);
    if (sources.length === 0) continue; // made up
    for (const s of sources) used.add(s.line);
    const total = sources.reduce((sum, s) => sum + Math.max(0, s.amount), 0);
    items.push({
      name: product.name.trim(),
      quantity: formatQuantity(total, product.unit),
      pantry: product.pantry,
    });
  }

  const isWater = (name: string) => /\b(woda|wody|water)\b/i.test(name);
  lines.forEach((line, i) => {
    if (used.has(i + 1) || (ignored.includes(i + 1) && isWater(line.name))) return;
    items.push({ name: line.name, quantity: describeQuantity(line), pantry: false });
  });

  return items;
}

// '2027-01-05' → '5.01'
function formatDate(iso: string): string {
  const [, month, day] = iso.split("-");
  return `${Number(day)}.${month}`;
}

/** The grocery list as copy-pasteable Markdown, with pantry staples in their own section. */
export function buildGroceryMarkdown(
  items: GroceryItem[],
  opts: { from: string; to: string; meals: number },
): string {
  const range =
    opts.from === opts.to
      ? formatDate(opts.from)
      : `${formatDate(opts.from)} – ${formatDate(opts.to)}`;
  const meals = `${opts.meals} ${plural(opts.meals, ["posiłek", "posiłki", "posiłków"])}`;
  const render = (item: GroceryItem) =>
    `- [ ] ${item.name}${item.quantity ? ` – ${item.quantity}` : ""}`;

  const toBuy = items.filter((i) => !i.pantry);
  const pantry = items.filter((i) => i.pantry);

  const out = ["## Lista zakupów", `*${range} · ${meals}*`, ""];
  out.push(...(toBuy.length > 0 ? toBuy.map(render) : ["_Brak składników._"]));
  if (pantry.length > 0) out.push("", "## Sprawdź, czy masz w domu", "", ...pantry.map(render));
  return `${out.join("\n")}\n`;
}
