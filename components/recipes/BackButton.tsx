"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { loadRecipeListState, buildRecipeQueryString } from "@/lib/recipe-session";

interface BackButtonProps {
  planDate?: string; // set when the recipe was opened from the meal plan
  fallbackHref?: string;
  label?: string;
  className?: string;
}

export default function BackButton({
  planDate,
  fallbackHref = "/recipes",
  label = "Back to recipes",
  className = "inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200 transition-colors py-2 -mt-2 mb-4 cursor-pointer",
}: BackButtonProps) {
  const router = useRouter();

  const getTargetHref = () => {
    const cached = loadRecipeListState();
    if (cached) {
      const qs = buildRecipeQueryString({
        search: cached.search,
        tags: cached.selectedTags,
        sortBy: cached.sortBy,
        onlyOurs: cached.onlyOurs,
        availableNow: cached.availableNow,
        proteins: cached.proteins,
      });
      return `/recipes${qs}`;
    }
    return fallbackHref;
  };

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    // If not a middle-click or cmd/ctrl click, navigate directly to target recipes list
    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
      e.preventDefault();
      const target = getTargetHref();
      router.push(target);
    }
  };

  if (planDate) {
    return (
      <Link href={`/plan?week=${planDate}`} className={className}>
        <ArrowLeft className="w-4 h-4" /> Back to plan
      </Link>
    );
  }

  return (
    <a
      href={fallbackHref}
      onClick={handleClick}
      className={className}
    >
      <ArrowLeft className="w-4 h-4" /> {label}
    </a>
  );
}
