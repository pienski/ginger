import { del, put } from "@vercel/blob";

// Every recipe owns at most one blob, stored under its own id, so uploading a
// new photo overwrites the previous one. photo_url may also be an external link,
// which we never touch in the store.
const BLOB_HOST_SUFFIX = ".public.blob.vercel-storage.com";

function photoPathname(recipeId: string): string {
  return `recipes/${recipeId}`;
}

function parseBlobUrl(url: string | null | undefined): URL | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.hostname.endsWith(BLOB_HOST_SUFFIX) ? parsed : null;
  } catch {
    return null;
  }
}

/** True for photos hosted in Vercel Blob (as opposed to external links). */
export function isStoredPhoto(url: string | null | undefined): boolean {
  return parseBlobUrl(url) !== null;
}

/** True if `url` is the blob owned by this recipe, whatever its `?v=` version. */
export function isOwnPhoto(url: string | null | undefined, recipeId: string): boolean {
  return parseBlobUrl(url)?.pathname === `/${photoPathname(recipeId)}`;
}

/** Store a recipe's photo, overwriting its previous one. Returns the URL to save. */
export async function storeRecipePhoto(recipeId: string, file: File): Promise<string> {
  const blob = await put(photoPathname(recipeId), file, {
    access: "public",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: file.type,
  });
  // The pathname never changes, so version the URL to get past browser/CDN caches.
  return `${blob.url}?v=${Date.now()}`;
}

/**
 * Delete a photo from the store; no-op for external links. Never throws: a
 * leftover blob must not fail a request whose database change already succeeded.
 */
export async function deleteStoredPhoto(url: string | null | undefined): Promise<void> {
  const parsed = parseBlobUrl(url);
  if (!parsed) return;
  try {
    await del(parsed.origin + parsed.pathname);
  } catch (error) {
    console.error("Failed to delete image from blob storage:", error);
  }
}
