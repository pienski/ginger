import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { getPlannedMealsInRange } from "@/lib/actions/grocery";
import { authOptions } from "@/lib/auth";
import { createGroceryList } from "@/lib/llm/groceryList";
import { buildGroceryMarkdown, mergeIngredients } from "@/lib/markdown/grocery";

export const maxDuration = 60; // the LLM usually needs 5-10 seconds

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_MEALS = 100;

interface RequestedMeal {
  date: string;
  category: string;
  servings: number;
}

function isRequestedMeal(m: unknown): m is RequestedMeal {
  if (typeof m !== "object" || m === null) return false;
  const { date, category, servings } = m as Record<string, unknown>;
  return (
    typeof date === "string" &&
    DATE_RE.test(date) &&
    typeof category === "string" &&
    Number.isInteger(servings) &&
    (servings as number) > 0
  );
}

// Builds a grocery list for the chosen slots of the family's meal plan. The browser only
// says which slots and how many servings; the ingredients come from the database.
export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  try {
    const { from, to, meals: requested } = await request.json();

    if (typeof from !== "string" || typeof to !== "string" || !DATE_RE.test(from) || !DATE_RE.test(to)) {
      return new NextResponse("Invalid or missing dates", { status: 400 });
    }
    if (
      !Array.isArray(requested) ||
      requested.length === 0 ||
      requested.length > MAX_MEALS ||
      !requested.every(isRequestedMeal)
    ) {
      return new NextResponse("Invalid or missing meals", { status: 400 });
    }

    const servings = new Map(requested.map((m) => [`${m.date}|${m.category}`, m.servings]));
    const meals = (await getPlannedMealsInRange(from, to)).flatMap((m) => {
      const chosen = servings.get(`${m.date}|${m.category}`);
      return chosen ? [{ ...m, servings: chosen }] : [];
    });
    if (meals.length === 0) {
      return new NextResponse("These meals are no longer planned", { status: 400 });
    }

    const items = await createGroceryList(mergeIngredients(meals));
    return NextResponse.json({
      markdown: buildGroceryMarkdown(items, { from, to, meals: meals.length }),
    });
  } catch (error) {
    console.error("Failed to create grocery list:", error);
    return new NextResponse("Failed to create grocery list", { status: 500 });
  }
}
