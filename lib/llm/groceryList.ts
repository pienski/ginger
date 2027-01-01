import { generateObject, NoObjectGeneratedError } from "ai";
import { z } from "zod";
import {
  buildGroceryItems,
  describeQuantity,
  GROCERY_UNITS,
  type GroceryItem,
  type GroceryLine,
} from "../markdown/grocery";
import { PANTRY } from "../pantry";
import { model } from "./model";

const groceryListSchema = z.object({
  products: z.array(
    z.object({
      name: z.string().describe("Product name in Polish, e.g. 'jajka'"),
      unit: z.enum(GROCERY_UNITS).describe("The one unit used for all amounts of this product"),
      pantry: z.boolean().describe("True only if the product is on the pantry list"),
      sources: z
        .array(
          z.object({
            line: z.number().int().describe("Number of the input line"),
            amount: z
              .number()
              .describe("Amount from that line converted to `unit`; 0 if the line has no amount"),
          }),
        )
        .describe("All input lines that are this product"),
    }),
  ),
  ignored: z.array(z.number().int()).describe("Numbers of the lines that are just water"),
});

const SYSTEM = `You turn ingredients from several recipes into one shopping list in Polish.
Each input line is "number. ingredient | amount". Lines are in Polish or English.

Merging:
- Put all lines that mean the same product in the shop into one product, regardless of language, word form, size or preparation: "garlic, minced", "ząbki czosnku" and "czosnek" are one product; so are "jajko", "duże jajka" and "eggs", and "sok z cytryny" and "lemon, juiced" (buy lemons). Egg yolks and whites are bought as eggs.
- Each product appears once. Keep products apart when one can't replace the other: fresh and dried herbs, fresh and ground ginger, red and white onion, smoked and plain tofu, sweet and smoked paprika, milk and coconut milk.
- Every line number must be in some product or in "ignored". A line naming two products ("sól i pieprz") goes to both. If a line offers a choice ("miód lub syrop klonowy"), use an option that is already on the list, otherwise the first one.
- Only water goes to "ignored".

Amounts:
- Do not add anything up. For each line give its own amount, converted to the product's unit.
- Choose the unit in which the product is bought: "szt." for eggs, vegetables and fruit, "g" for meat, fish, cheese and loose vegetables, "puszka", "słoik" or "opakowanie" for packaged products, "ząbek" for garlic. For pantry products use the unit most of the lines use.
- Units in the input: tsp = łyżeczka (5 ml), Tbsp = łyżka (15 ml), cup = szklanka (240 ml), can = puszka, jar = słoik, pkg = opakowanie, clove = ząbek. A number without a unit means pieces; for meat and fish it means portions of 150 g each, so convert it when the unit is "g". An amount in brackets is the same amount in other units, not an extra one.
- When units differ, estimate, and never count slices, handfuls or spoons as whole pieces: 1 halloumi = 8 slices = 225 g, 1 lemon or lime = 3 Tbsp of juice, 1 can of chickpeas or beans = 240 g drained = 1.5 cup, 1 can of coconut milk = 400 ml, 1 stock cube (buy "bulion w kostce", in "szt.") = 500 ml of stock. If a recipe uses the zest of a fruit, give 0 when its juice is also on the list.

Names:
- Natural Polish, in the form used on a shopping list, without preparation or quantity: "marchew", "pierś z kurczaka", "jajka". Keep details that matter in the shop, such as "twarde tofu" or "śmietanka 30%".

Order: as in a shop: vegetables and fruit, bread, dairy and eggs, meat and fish, then the rest.

Pantry: set "pantry" to true only for products on this list (matched by meaning), and false for everything else. These are never pantry products: fresh herbs, fresh ginger, fresh chilli, pasta and noodles, canned food, olives, capers, garlic and onions.
${PANTRY.map((p) => `- ${p}`).join("\n")}`;

export async function createGroceryList(lines: GroceryLine[]): Promise<GroceryItem[]> {
  if (lines.length === 0) return [];

  const generate = () =>
    generateObject({
      model,
      schema: groceryListSchema,
      temperature: 0,
      // Thinking takes over a minute for a week of meals and hardly improves the list.
      providerOptions: { deepseek: { thinking: { type: "disabled" } } },
      system: SYSTEM,
      prompt: lines
        .map((line, i) => `${i + 1}. ${line.name} | ${describeQuantity(line) || "no amount"}`)
        .join("\n"),
    });

  // Now and then the answer is not valid JSON; a second try is usually fine.
  const { object } = await generate().catch((error) => {
    if (!NoObjectGeneratedError.isInstance(error)) throw error;
    return generate();
  });

  return buildGroceryItems(lines, object.products, object.ignored);
}
