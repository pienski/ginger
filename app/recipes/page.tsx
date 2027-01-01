import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import RecipeList from "@/components/recipes/RecipeList";
import AddRecipeDropdown from "@/components/recipes/AddRecipeDropdown";
import { getRecipes, getAllTags, getProteinsByTag } from "@/lib/actions/recipes";
import { currentMonth } from "@/lib/availability";
import { parseProteinFilters, proteinsFor } from "@/lib/protein";
import { parseSort } from "@/lib/search/sort";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Recipes",
};

export const dynamic = "force-dynamic";

interface RecipesPageProps {
  searchParams?: Promise<{
    search?: string;
    tags?: string;
    sortBy?: string;
    onlyOurs?: string;
    availableNow?: string;
    protein?: string;
  }>;
}

export default async function RecipesPage({ searchParams }: RecipesPageProps) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const resolved = searchParams ? await searchParams : {};
  const search = (resolved.search || "").trim();
  const rawTags = resolved.tags;
  const tags = rawTags
    ? rawTags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
    : [];
  const sortBy = parseSort(resolved.sortBy, search);
  const onlyOurs = resolved.onlyOurs === "true";
  const availableNow = resolved.availableNow === "true";
  const proteins = parseProteinFilters(resolved.protein);

  const categories = process.env.CATEGORIES 
    ? process.env.CATEGORIES.split(',').map(c => c.trim()).filter(Boolean) 
    : [];

  const [initialPage, allTags, proteinsByTag] = await Promise.all([
    getRecipes({
      limit: 15,
      search,
      tags,
      sortBy,
      includeOtherFamilies: !onlyOurs,
      availableIn: availableNow ? currentMonth() : undefined,
      proteins: proteinsFor(proteins),
    }),
    getAllTags(),
    getProteinsByTag(),
  ]);

  return (
    <div className="container mx-auto px-4 py-5 md:py-8">
      <div className="flex justify-between items-center mb-5 md:mb-8">
        <h1 className="text-3xl font-bold">Recipes</h1>
        <AddRecipeDropdown />
      </div>

      <RecipeList 
        initialPage={initialPage} 
        categories={categories} 
        serverTags={allTags}
        proteinsByTag={proteinsByTag}
        initialFilters={{
          search,
          tags,
          sortBy,
          onlyOurs,
          availableNow,
          proteins,
        }}
      />
    </div>
  );
}
