import { Fragment } from "react";
import { cn } from "@/lib/utils";
import type { SearchMatch, Segment } from "@/lib/search/types";

const SNIPPET_LABEL = {
  description: "Description",
  directions: "Directions",
  notes: "Notes",
} as const;

export function Highlight({ segments }: { segments: Segment[] }) {
  return segments.map((segment, i) =>
    segment.hit ? (
      <mark key={i} className="bg-amber-100 dark:bg-amber-500/25 text-inherit rounded-sm">
        {segment.text}
      </mark>
    ) : (
      <Fragment key={i}>{segment.text}</Fragment>
    ),
  );
}

/** Where a search matched, when the title and tags do not show it. */
export function MatchDetails({ match, className }: { match: SearchMatch; className?: string }) {
  const { ingredients, moreIngredients, snippet } = match;
  if (ingredients.length === 0 && !snippet) return null;

  return (
    <div className={cn("space-y-1 text-xs leading-relaxed text-gray-500 dark:text-gray-400", className)}>
      {ingredients.length > 0 && (
        <p className="line-clamp-2">
          <span className="font-semibold">Ingredients: </span>
          {ingredients.map((segments, i) => (
            <Fragment key={i}>
              {i > 0 && ", "}
              <Highlight segments={segments} />
            </Fragment>
          ))}
          {moreIngredients > 0 && ` +${moreIngredients} more`}
        </p>
      )}
      {snippet && (
        <p className="line-clamp-2">
          <span className="font-semibold">{SNIPPET_LABEL[snippet.field]}: </span>
          <Highlight segments={snippet.segments} />
        </p>
      )}
    </div>
  );
}
