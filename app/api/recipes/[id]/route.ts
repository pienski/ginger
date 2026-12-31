import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { recipes } from "@/lib/db/schema";
import { parseMonths } from "@/lib/availability";
import { parseProtein } from "@/lib/protein";
import { deleteStoredPhoto, isOwnPhoto, isStoredPhoto } from "@/lib/photos";
import { eq, and, or } from "drizzle-orm";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);

  if (!session) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  try {
    const { id } = await params;
    const recipe = await db.query.recipes.findFirst({
      where: and(
        eq(recipes.id, id),
        or(eq(recipes.familyId, session.user.familyId), eq(recipes.isShared, true))
      ),
    });

    if (!recipe) {
      return new NextResponse("Not Found", { status: 404 });
    }

    return NextResponse.json(recipe);
  } catch (error) {
    console.error("Failed to fetch recipe:", error);
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);

  if (!session) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  try {
    const { id } = await params;
    const body = await request.json();
    const { title, description, photo_position, tags, servings, ingredients, use_ingredient_groups, directions, notes, source_url, isShared } = body;

    if (!title || !servings || !ingredients || !directions) {
      return new NextResponse("Missing required fields", { status: 400 });
    }

    // Left out by forms opened before this field existed: keep the saved months then.
    const available_months =
      body.available_months === undefined ? undefined : parseMonths(body.available_months);
    if (available_months === null) {
      return new NextResponse("Invalid availability months", { status: 400 });
    }

    // Likewise: undefined leaves the saved protein as it is.
    const main_protein = parseProtein(body.main_protein);
    if (main_protein === undefined && body.main_protein !== undefined) {
      return new NextResponse("Invalid main protein", { status: 400 });
    }

    const ownRecipe = and(eq(recipes.id, id), eq(recipes.familyId, session.user.familyId));
    const existing = await db.query.recipes.findFirst({
      where: ownRecipe,
      columns: { photo_url: true },
    });
    if (!existing) {
      return new NextResponse("Not Found", { status: 404 });
    }

    // Only /api/upload may attach stored photos. Otherwise a recipe could claim
    // another recipe's photo, and deleting one would delete the other's.
    let photo_url: string | null = body.photo_url || null;
    if (isStoredPhoto(photo_url) && photo_url !== existing.photo_url) {
      if (!isOwnPhoto(photo_url, id)) {
        return new NextResponse("This photo belongs to another recipe. Upload it instead.", { status: 400 });
      }
      // Outdated version of this recipe's photo (e.g. replaced from another tab).
      photo_url = existing.photo_url;
    }

    const [updatedRecipe] = await db
      .update(recipes)
      .set({
        title,
        isShared: !!isShared,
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
        updated_at: new Date(),
      })
      .where(ownRecipe)
      .returning();

    if (!updatedRecipe) {
      return new NextResponse("Not Found", { status: 404 });
    }

    // The photo was removed or replaced by an external link.
    if (existing.photo_url !== photo_url) {
      await deleteStoredPhoto(existing.photo_url);
    }

    return NextResponse.json(updatedRecipe);
  } catch (error) {
    console.error("Failed to update recipe:", error);
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);

  if (!session) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  try {
    const { id } = await params;
    const [deletedRecipe] = await db
      .delete(recipes)
      .where(and(eq(recipes.id, id), eq(recipes.familyId, session.user.familyId)))
      .returning();

    if (!deletedRecipe) {
      return new NextResponse("Not Found", { status: 404 });
    }

    await deleteStoredPhoto(deletedRecipe.photo_url);

    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error("Failed to delete recipe:", error);
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}
