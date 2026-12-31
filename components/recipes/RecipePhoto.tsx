/* eslint-disable @next/next/no-img-element */
import { placeholderPhoto, type PlaceholderRecipe } from "@/lib/placeholder";
import { cn } from "@/lib/utils";

interface RecipePhotoProps {
  recipe: PlaceholderRecipe & { photo_url: string | null; photo_position: string | null };
  className?: string;
}

/** The recipe's photo, or a picture drawn from the recipe if it has none. */
export default function RecipePhoto({ recipe, className }: RecipePhotoProps) {
  return (
    <img
      src={recipe.photo_url || placeholderPhoto(recipe)}
      // A drawn picture says nothing that the title next to it doesn't.
      alt={recipe.photo_url ? (recipe.title ?? "") : ""}
      loading="lazy"
      decoding="async"
      style={{ objectPosition: (recipe.photo_url && recipe.photo_position) || "50% 50%" }}
      className={cn("w-full h-full object-cover", className)}
    />
  );
}
