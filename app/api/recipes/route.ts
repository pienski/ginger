import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { recipes } from "@/lib/db/schema";
import { parseMonths } from "@/lib/availability";
import { parseProtein } from "@/lib/protein";
import { isStoredPhoto } from "@/lib/photos";

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);

  if (!session) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  try {
    const body = await request.json();
    const { title, description, photo_url, photo_position, tags, servings, ingredients, use_ingredient_groups, directions, notes, source_url, isShared } = body;

    if (!title || !servings || !ingredients || !directions) {
      return new NextResponse("Missing required fields", { status: 400 });
    }

    const available_months = parseMonths(body.available_months ?? []);
    if (!available_months) {
      return new NextResponse("Invalid availability months", { status: 400 });
    }

    const main_protein = parseProtein(body.main_protein ?? null);
    if (main_protein === undefined) {
      return new NextResponse("Invalid main protein", { status: 400 });
    }

    // Uploaded photos are attached via /api/upload; a stored photo sent here
    // would belong to another recipe.
    if (isStoredPhoto(photo_url)) {
      return new NextResponse("This photo belongs to another recipe. Upload it instead.", { status: 400 });
    }

    const [newRecipe] = await db.insert(recipes).values({
      familyId: session.user.familyId,
      createdByUserId: session.user.id,
      isShared: !!isShared,
      title,
      description,
      photo_url,
      photo_position,
      tags: tags || [],
      servings: Number(servings),
      available_months,
      main_protein,
      ingredients,
      use_ingredient_groups: !!use_ingredient_groups,
      directions,
      notes,
      source_url,
    }).returning();

    return NextResponse.json(newRecipe);
  } catch (error) {
    console.error("Failed to create recipe:", error);
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}
