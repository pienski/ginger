import { deepseek } from "@ai-sdk/deepseek";
import { generateObject } from "ai";
import { z } from "zod";
import { PROTEINS } from "../protein";

const ingredientSchema = z.object({
  name: z
    .string()
    .describe("The name of the ingredient, e.g., 'all-purpose flour'"),
  amount: z
    .number()
    .describe(
      "The numeric quantity, e.g., 1.5. Convert fractions like '1/2' to 0.5.",
    ),
  unit: z
    .string()
    .nullable()
    .describe(
      "The unit of measurement, e.g., 'cups', 'Tbsp', 'g'. Use null for countable items like '2 large eggs'.",
    ),
  metric_amount: z
    .number()
    .nullable()
    .optional()
    .describe(
      "If the text provides metric equivalents (like 120g), extract the number here.",
    ),
  metric_unit: z
    .enum(["g", "ml"])
    .nullable()
    .optional()
    .describe(
      "If the text provides metric equivalents, extract the unit ('g' or 'ml').",
    ),
  group: z
    .string()
    .nullable()
    .optional()
    .describe(
      "If the recipe has sections like 'For the cake' and 'For the frosting', put the section name here.",
    ),
});

const recipeSchema = z.object({
  title: z.string().describe("The name of the recipe"),
  description: z
    .string()
    .nullable()
    .describe("A brief summary or intro for the recipe"),
  servings: z
    .number()
    .describe(
      "The number of servings the recipe makes. Default to 2 if not specified.",
    ),
  tags: z
    .array(z.string())
    .describe(
      "A list of relevant tags like 'Dinner', 'Spicy', 'Dessert', 'Quick'",
    ),
  main_protein: z
    .enum(PROTEINS)
    .nullable()
    .describe(
      "The main protein source of the dish. If it contains any meat (including ham, bacon or sausage), " +
        "poultry or fish/seafood, even a little, use that one; with several of them, the largest. " +
        "Otherwise the one providing most of the protein: 'tofu' (also tempeh), 'legumes' (lentils, chickpeas, beans), " +
        "'eggs' or 'dairy'. Ignore eggs used only as a binder, cheese used only as a topping, and stock or fish sauce. " +
        "Use null for desserts, drinks, sauces and dishes without a real protein source.",
    ),
  ingredients: z.array(ingredientSchema),
  use_ingredient_groups: z
    .boolean()
    .describe(
      "True if the ingredients are organized into named groups/sections.",
    ),
  directions: z
    .array(z.string())
    .describe("An ordered list of steps to prepare the recipe"),
  notes: z
    .string()
    .nullable()
    .describe("Any extra tips, variations, or substitutions mentioned"),
  source_url: z
    .string()
    .nullable()
    .describe("The original URL if found in the text"),
});

// "deepseek-flash" always points to the latest Flash version.
const MODEL = process.env.DEEPSEEK_MODEL || "deepseek-flash";

export async function parseRecipe(text: string) {
  const { object } = await generateObject({
    model: deepseek(MODEL),
    schema: recipeSchema,
    system:
      "You are an expert chef and recipe editor. Extract a structured recipe from the provided text. " +
      "Standardize fraction amounts to decimals (e.g., 1/2 becomes 0.5, 1/4 becomes 0.25). " +
      "Use standardized units where possible (even if a recipe is in Polish): tsp, Tbsp, cup, piece, can, jar, handful, pkg, clove, pinch, slice. " +
      "Use only singular forms of units (e.g., use 'cup' even if amount is 2). " +
      "If no quantity is provided for an ingredient, return '0' as quantity and don't provide any unit" +
      "If the recipe has distinct sections (e.g., 'For the crust', 'For the filling'), set 'use_ingredient_groups' to true and assign the section name to each ingredient's 'group' field. " +
      "If no sections are found, 'use_ingredient_groups' should be false and 'group' should be null or empty. " +
      "Clean up ingredient names (e.g., '2 cups of sifted flour' -> amount: 2, unit: 'cups', name: 'sifted flour'). Keep the details in the ingredient name (e.g. 'garlic, crushed' or 'potatoes, cut into 1 cm cubes')" +
      "If the text was provided in Polish - keep the output text in Polish. If in English - keep it in English." +
      "NEVER provide any tags",
    prompt: text,
  });

  return object;
}
