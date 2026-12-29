import { sql } from "drizzle-orm";
import { recipes } from "./schema";

/** Recipes that can be prepared in the given month (1-12). Same rule as isAvailableIn(). */
export const availableInMonth = (month: number) =>
  sql`(${recipes.available_months} = '[]'::jsonb or ${recipes.available_months} @> ${JSON.stringify([month])}::jsonb)`;
