import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { and, eq } from "drizzle-orm";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { recipes } from "@/lib/db/schema";
import { deleteStoredPhoto, isOwnPhoto, storeRecipePhoto } from "@/lib/photos";

// Set the photo of an existing recipe owned by the user's family. Each recipe has
// a single blob named after its id, so this replaces any previous photo.
export async function POST(request: Request) {
  const session = await getServerSession(authOptions);

  if (!session) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const recipeId = formData.get("recipeId");

    if (!(file instanceof File)) {
      return new NextResponse("No file provided", { status: 400 });
    }
    if (!file.type.startsWith("image/")) {
      return new NextResponse("File must be an image", { status: 400 });
    }
    if (typeof recipeId !== "string" || !recipeId) {
      return new NextResponse("Missing recipeId", { status: 400 });
    }

    const ownRecipe = and(
      eq(recipes.id, recipeId),
      eq(recipes.familyId, session.user.familyId),
    );
    const existing = await db.query.recipes.findFirst({
      where: ownRecipe,
      columns: { photo_url: true },
    });
    if (!existing) {
      return new NextResponse("Recipe not found", { status: 404 });
    }

    const photo_url = await storeRecipePhoto(recipeId, file);
    const [updatedRecipe] = await db
      .update(recipes)
      .set({ photo_url, updated_at: new Date() })
      .where(ownRecipe)
      .returning();

    if (!updatedRecipe) {
      // The recipe was deleted while the photo was uploading.
      await deleteStoredPhoto(photo_url);
      return new NextResponse("Recipe not found", { status: 404 });
    }

    // Photos uploaded before id-based names live under a different pathname.
    if (!isOwnPhoto(existing.photo_url, recipeId)) {
      await deleteStoredPhoto(existing.photo_url);
    }

    return NextResponse.json(updatedRecipe);
  } catch (error) {
    console.error("Upload error:", error);
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}
