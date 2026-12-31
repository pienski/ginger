"use server";

import { db } from "@/lib/db";
import { recipes, mealPlan, families } from "@/lib/db/schema";
import { availableInMonth } from "@/lib/db/filters";
import { desc, asc, eq, inArray, sql, and, or } from "drizzle-orm";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { loadSearchDocs } from "@/lib/search/docs";
import { buildSearchIndex, searchRecipes } from "@/lib/search/engine";
import type { Protein, ProteinsByTag } from "@/lib/protein";
import type { RecipePage, RecipeQuery } from "@/lib/search/types";

const MAX_PAGE_SIZE = 50;

/**
 * A page of recipe cards. In the browser, use queryRecipes() (lib/search/client.ts)
 * instead: it searches without calling the server.
 */
export async function getRecipes(params: RecipeQuery = {}): Promise<RecipePage> {
  const session = await getServerSession(authOptions);
  if (!session) throw new Error("Unauthorized");

  const familyId = session.user.familyId;
  const { search = "", tags = [], sortBy = "recently_added", includeOtherFamilies = true, availableIn, proteins = [] } = params;
  const limit = Math.min(params.limit ?? 15, MAX_PAGE_SIZE);
  const offset = params.offset ?? 0;

  if (search.trim()) {
    const index = buildSearchIndex(await loadSearchDocs(familyId));
    return searchRecipes(index, { ...params, limit, offset });
  }

  const whereConditions = [
    includeOtherFamilies
      ? or(eq(recipes.familyId, familyId), eq(recipes.isShared, true))!
      : eq(recipes.familyId, familyId)
  ];

  if (tags.length > 0) {
    // Check if the recipe's tags array contains all requested tags
    whereConditions.push(sql`${recipes.tags} @> ${JSON.stringify(tags)}::jsonb`);
  }

  if (availableIn !== undefined) {
    whereConditions.push(availableInMonth(availableIn));
  }

  if (proteins.length > 0) {
    whereConditions.push(inArray(recipes.main_protein, proteins));
  }

  const query = db
    .select({
      id: recipes.id,
      title: recipes.title,
      photo_url: recipes.photo_url,
      photo_position: recipes.photo_position,
      tags: recipes.tags,
      servings: recipes.servings,
      available_months: recipes.available_months,
      main_protein: recipes.main_protein,
      created_at: recipes.created_at,
      updated_at: recipes.updated_at,
      last_cooked_at: sql<string | null>`max(${mealPlan.date})`,
      family: {
        name: families.name,
      }
    })
    .from(recipes)
    .leftJoin(
      mealPlan,
      and(
        eq(recipes.id, mealPlan.recipe_id),
        eq(mealPlan.familyId, familyId)
      )
    )
    .leftJoin(families, eq(recipes.familyId, families.id))
    .where(and(...whereConditions))
    .groupBy(recipes.id, families.id);

  // Ties need a fixed order too, or recipes could repeat or go missing between pages.
  const newestFirst = [desc(recipes.created_at), asc(recipes.id)];
  if (sortBy === "recently_cooked") {
    // Sort by most recently eaten (max meal_plan.date) descending, with nulls last
    query.orderBy(sql`max(${mealPlan.date}) DESC NULLS LAST`, ...newestFirst);
  } else if (sortBy === "alphabetical") {
    query.orderBy(asc(recipes.title), ...newestFirst);
  } else {
    query.orderBy(...newestFirst);
  }

  // One extra row tells whether there is another page.
  const rows = await query.limit(limit + 1).offset(offset);
  return { recipes: rows.slice(0, limit), hasMore: rows.length > limit, searchInfo: null };
}

export async function getAllTags() {
  const session = await getServerSession(authOptions);
  if (!session) throw new Error("Unauthorized");
  
  const familyId = session.user.familyId;
  const results = await db.execute(
    sql`SELECT DISTINCT jsonb_array_elements_text(${recipes.tags}) as tag FROM ${recipes} WHERE ${recipes.familyId} = ${familyId} OR ${recipes.isShared} = true ORDER BY tag ASC`
  );
  return results.map((r) => r.tag as string);
}

/** Which main proteins occur with each tag, to offer only filters that find something. */
export async function getProteinsByTag(): Promise<ProteinsByTag> {
  const session = await getServerSession(authOptions);
  if (!session) throw new Error("Unauthorized");

  const familyId = session.user.familyId;
  const rows = await db.execute<{ tag: string; protein: Protein }>(
    sql`SELECT DISTINCT jsonb_array_elements_text(${recipes.tags}) AS tag, ${recipes.main_protein} AS protein FROM ${recipes} WHERE ${recipes.main_protein} IS NOT NULL AND (${recipes.familyId} = ${familyId} OR ${recipes.isShared} = true)`
  );
  const byTag: ProteinsByTag = {};
  for (const { tag, protein } of rows) (byTag[tag] ??= []).push(protein);
  return byTag;
}
