// Server side of recipe search: loads what lib/search/engine.ts works on.
// Callers must take `familyId` from the session.

import { db } from "@/lib/db";
import { families, mealPlan, recipes } from "@/lib/db/schema";
import { eq, or, sql } from "drizzle-orm";
import { cleanText } from "./text";
import type { SearchDoc } from "./types";

const readableBy = (familyId: string) =>
  or(eq(recipes.familyId, familyId), eq(recipes.isShared, true));

const lastCookedBy = (familyId: string) =>
  sql<string | null>`(select max(${mealPlan.date}) from ${mealPlan} where ${mealPlan.recipe_id} = ${recipes.id} and ${mealPlan.familyId} = ${familyId})`;

/** Every recipe the family may read, reduced to its card and searchable text. */
export async function loadSearchDocs(familyId: string): Promise<SearchDoc[]> {
  const rows = await db
    .select({
      id: recipes.id,
      familyId: recipes.familyId,
      title: recipes.title,
      description: recipes.description,
      photo_url: recipes.photo_url,
      photo_position: recipes.photo_position,
      tags: recipes.tags,
      servings: recipes.servings,
      available_months: recipes.available_months,
      main_protein: recipes.main_protein,
      // Names only: amounts and units are most of this column's size.
      ingredients: sql<string[]>`jsonb_path_query_array(${recipes.ingredients}, '$[*].name')`,
      directions: recipes.directions,
      notes: recipes.notes,
      created_at: recipes.created_at,
      updated_at: recipes.updated_at,
      last_cooked_at: lastCookedBy(familyId),
      family: { name: families.name },
    })
    .from(recipes)
    .leftJoin(families, eq(recipes.familyId, families.id))
    .where(readableBy(familyId));

  return rows.map(({ familyId: owner, ...row }) => ({
    ...row,
    own: owner === familyId,
    title: row.title.normalize("NFC"),
    tags: row.tags,
    description: row.description && cleanText(row.description),
    notes: row.notes && cleanText(row.notes),
    ingredients: row.ingredients.map(cleanText),
    directions: row.directions.map(cleanText),
  }));
}

/** Changes whenever loadSearchDocs() would return something else. Much cheaper to compute. */
export async function getSearchDocsVersion(familyId: string): Promise<string> {
  const [row] = await db
    .select({
      version: sql<string>`md5(${familyId}::text || coalesce(string_agg(
        concat_ws('|', ${recipes.id}, ${recipes.updated_at}, ${recipes.photo_url}, coalesce(${recipes.main_protein}, ''), ${families.name}, ${lastCookedBy(familyId)}),
        ',' order by ${recipes.id}), ''))`,
    })
    .from(recipes)
    .leftJoin(families, eq(recipes.familyId, families.id))
    .where(readableBy(familyId));
  return row.version;
}
