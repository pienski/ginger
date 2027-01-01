"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Ban, Check, Loader2, Search, X, Utensils } from "lucide-react";
import { cn, getTagStyles } from "@/lib/utils";
import { formatDayMonth, getTodayISO, monthOf, type WeekDay } from "@/lib/dates";
import { formatMonths, isAvailableIn } from "@/lib/availability";
import { getSuggestions } from "@/lib/actions/meal-plan";
import { queryRecipes, warmSearchIndex } from "@/lib/search/client";
import { proteinFilterOptions, proteinsFor, type Protein, type ProteinFilter, type ProteinsByTag } from "@/lib/protein";
import type { SearchMatch } from "@/lib/search/types";
import { MatchDetails } from "@/components/recipes/SearchHighlights";
import ProteinBadge from "@/components/recipes/ProteinBadge";
import RecipePhoto from "@/components/recipes/RecipePhoto";
import { ProteinFilterChips } from "@/components/recipes/ProteinChips";

export interface PickerItem {
  id: string;
  title: string;
  photo_url: string | null;
  photo_position: string | null;
  tags: string[];
  main_protein: Protein | null;
  last_eaten: string | null; // 'YYYY-MM-DD'
  available_months?: number[]; // only on search results; suggestions are always available
  match?: SearchMatch; // only on search results
}

// Sentinel "recipe" for a deliberate skip; persisted as recipe_id = null.
export const NO_MEAL_ID = "__no_meal__";
export const NO_MEAL_ITEM: PickerItem = {
  id: NO_MEAL_ID,
  title: "No meal",
  photo_url: null,
  photo_position: null,
  tags: [],
  main_protein: null,
  last_eaten: null,
};

// Focus the search box when it appears, but not on touch screens: the on-screen
// keyboard would cover the suggestions.
const focusWithMouse = (input: HTMLInputElement | null) => {
  if (input && window.matchMedia("(hover: hover) and (pointer: fine)").matches) input.focus();
};

interface RecipePickerModalProps {
  weekDays: WeekDay[];
  initialDate: string; // the clicked cell's day (pre-selected)
  category: string;
  presetRecipe?: PickerItem | null; // "Repeat" mode: recipe already chosen
  initialServings?: number; // servings to pre-fill the stepper with (default 2)
  initialCustomText?: string; // the cell's current custom meal, to edit
  proteinsByTag: ProteinsByTag;
  occupied: Record<string, string>; // date -> existing recipe title for this category
  onClose: () => void;
  onConfirm: (recipe: PickerItem, dates: string[], servings: number) => void;
}

export default function RecipePickerModal({
  weekDays,
  initialDate,
  category,
  presetRecipe = null,
  initialServings = 2,
  initialCustomText = "",
  proteinsByTag,
  occupied,
  onClose,
  onConfirm,
}: RecipePickerModalProps) {
  const [selectedRecipe, setSelectedRecipe] = useState<PickerItem | null>(presetRecipe);
  const [selectedDates, setSelectedDates] = useState<string[]>([initialDate]);
  const [servings, setServings] = useState(initialServings);

  // Recipe-list state (only used in the "choose recipe" step).
  const [showAll, setShowAll] = useState(false);
  const [proteins, setProteins] = useState<ProteinFilter[]>([]);
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [items, setItems] = useState<PickerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [customMealText, setCustomMealText] = useState(initialCustomText);

  const inDayStep = selectedRecipe !== null;
  const isNoMeal = selectedRecipe?.id === NO_MEAL_ID;

  // Close on Escape.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Debounce the search box.
  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 150);
    return () => clearTimeout(t);
  }, [search]);

  // Fetch: ranked suggestions when empty, recipe search otherwise.
  useEffect(() => {
    let cancelled = false;
    // Searches usually finish at once; a spinner would only flicker.
    const spinner = setTimeout(() => setLoading(true), 150);
    (async () => {
      let result: PickerItem[];
      if (debounced) {
        const { recipes } = await queryRecipes({
          search: debounced,
          tags: showAll ? [] : [category],
          proteins: proteinsFor(proteins),
          limit: 20,
          includeOtherFamilies: true,
        });
        result = recipes.map((r) => ({
          id: r.id,
          title: r.title,
          photo_url: r.photo_url,
          photo_position: r.photo_position,
          tags: r.tags,
          main_protein: r.main_protein,
          last_eaten: r.last_cooked_at,
          available_months: r.available_months,
          match: r.match,
        }));
      } else {
        const suggestions = await getSuggestions({
          category,
          date: initialDate,
          today: getTodayISO(),
          all: showAll,
          proteins: proteinsFor(proteins),
        });
        result = suggestions.map((s) => ({
          id: s.id,
          title: s.title,
          photo_url: s.photo_url,
          photo_position: s.photo_position,
          tags: s.tags,
          main_protein: s.main_protein,
          last_eaten: s.last_eaten,
        }));
      }
      if (!cancelled) {
        clearTimeout(spinner);
        setItems(result);
        setLoading(false);
      }
    })().catch((err) => {
      console.error("Failed to load recipes:", err);
      if (cancelled) return;
      clearTimeout(spinner);
      setItems([]);
      setLoading(false);
    });
    return () => {
      cancelled = true;
      clearTimeout(spinner);
    };
  }, [debounced, showAll, proteins, category, initialDate]);

  const toggleDate = (date: string) =>
    setSelectedDates((prev) =>
      prev.includes(date) ? prev.filter((d) => d !== date) : [...prev, date],
    );

  const scrollerRef = useRef<HTMLDivElement>(null);
  const initialDay = weekDays.find((d) => d.date === initialDate);
  const allSelected = selectedDates.length === weekDays.length;
  const toggleAll = () =>
    setSelectedDates(allSelected ? [initialDate] : weekDays.map((d) => d.date));

  // Selected days that already hold a *different* meal — i.e. ones we'd overwrite.
  const replacing = useMemo(
    () =>
      weekDays.filter(
        (d) =>
          selectedDates.includes(d.date) &&
          occupied[d.date] &&
          occupied[d.date] !== selectedRecipe?.title,
      ),
    [weekDays, selectedDates, occupied, selectedRecipe],
  );

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start md:items-center justify-center md:p-4 bg-black/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full h-dvh md:h-auto md:max-w-lg md:max-h-[85vh] flex flex-col bg-white dark:bg-zinc-900 md:rounded-2xl shadow-2xl md:border border-gray-100 dark:border-zinc-800 animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2 md:py-4 border-b border-gray-100 dark:border-zinc-800">
          <div className="min-w-0">
            <h2 className="text-lg font-bold">
              {inDayStep ? "Add to which days?" : "Choose a meal"}
            </h2>
            <p className="text-sm text-gray-500 dark:text-gray-400 truncate">
              {category}
              {!inDayStep && initialDay && ` · ${initialDay.dayName} ${initialDay.label}`}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-3 -mr-2 md:p-2 md:mr-0 rounded-full hover:bg-gray-100 dark:hover:bg-zinc-800 text-gray-500"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {inDayStep ? (
          /* ---- Step 2: choose which days ---- */
          <>
            <div className="p-4 flex flex-col gap-4 overflow-y-auto overscroll-contain">
              {/* Chosen recipe */}
              <div className="flex items-center gap-3 p-2 rounded-xl bg-gray-50 dark:bg-zinc-800/50">
                <div className="w-12 h-12 shrink-0 rounded-lg overflow-hidden bg-gray-100 dark:bg-zinc-800 flex items-center justify-center">
                  {isNoMeal ? (
                    selectedRecipe!.title !== "No meal" ? (
                      <Utensils className="w-5 h-5 text-gray-400" />
                    ) : (
                      <Ban className="w-5 h-5 text-gray-400" />
                    )
                  ) : (
                    <RecipePhoto recipe={selectedRecipe!} />
                  )}
                </div>
                <p className="font-medium line-clamp-2 md:line-clamp-1 flex-1 min-w-0">{selectedRecipe!.title}</p>
                <button
                  onClick={() => setSelectedRecipe(null)}
                  className="flex items-center gap-1 py-3 md:py-0 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Change
                </button>
              </div>

              {/* Servings to cook (drives the grocery list) */}
              {!isNoMeal && (
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
                    Servings to cook
                  </span>
                  <div className="flex items-center gap-1 border border-gray-100 dark:border-zinc-800 rounded-lg p-1 bg-gray-50/50 dark:bg-zinc-800/50">
                    <button
                      type="button"
                      onClick={() => setServings((s) => Math.max(1, s - 1))}
                      className="w-10 h-10 md:w-7 md:h-7 flex items-center justify-center hover:bg-white dark:hover:bg-zinc-700 rounded-md transition-colors text-gray-500 dark:text-gray-400"
                      aria-label="Fewer servings"
                    >
                      −
                    </button>
                    <span className="w-8 text-center text-sm font-bold text-gray-900 dark:text-gray-100">
                      {servings}
                    </span>
                    <button
                      type="button"
                      onClick={() => setServings((s) => s + 1)}
                      className="w-10 h-10 md:w-7 md:h-7 flex items-center justify-center hover:bg-white dark:hover:bg-zinc-700 rounded-md transition-colors text-gray-500 dark:text-gray-400"
                      aria-label="More servings"
                    >
                      +
                    </button>
                  </div>
                </div>
              )}

              {/* Day toggles */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
                    Add to
                  </span>
                  <button
                    onClick={toggleAll}
                    className="py-3 -my-3 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    {allSelected ? "Just this day" : "Whole week"}
                  </button>
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {weekDays.map((d) => {
                    const active = selectedDates.includes(d.date);
                    const isOccupied = !!occupied[d.date];
                    return (
                      <button
                        key={d.date}
                        onClick={() => toggleDate(d.date)}
                        title={isOccupied ? `Replaces ${occupied[d.date]}` : undefined}
                        className={cn(
                          "relative flex flex-col items-center py-2 rounded-lg border text-center transition-colors",
                          active
                            ? "border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-900/20 dark:text-blue-300 dark:border-blue-500"
                            : "border-gray-200 dark:border-zinc-800 text-gray-600 dark:text-gray-300 hover:border-gray-300 dark:hover:border-zinc-700",
                        )}
                      >
                        <span className="text-xs md:text-[11px] font-semibold">{d.dayName}</span>
                        <span className="text-xs md:text-[10px] text-gray-400">{d.label}</span>
                        {isOccupied && (
                          <span
                            className={cn(
                              "absolute top-1 right-1 w-1.5 h-1.5 rounded-full",
                              active ? "bg-blue-500" : "bg-amber-400",
                            )}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
                {replacing.length > 0 && (
                  <p className="mt-2 text-xs md:text-[11px] text-amber-600 dark:text-amber-400">
                    Replaces existing meals on {replacing.map((d) => d.dayName).join(", ")}.
                  </p>
                )}
              </div>
            </div>

            {/* Confirm */}
            <div className="p-4 border-t border-gray-100 dark:border-zinc-800">
              <button
                onClick={() => onConfirm(selectedRecipe!, selectedDates, servings)}
                disabled={selectedDates.length === 0}
                className={cn(
                  "w-full flex items-center justify-center gap-2 py-2.5 rounded-xl font-semibold transition-colors",
                  selectedDates.length === 0
                    ? "bg-gray-100 text-gray-400 dark:bg-zinc-800 dark:text-gray-600 cursor-not-allowed"
                    : "bg-blue-600 text-white hover:bg-blue-700",
                )}
              >
                <Check className="w-4 h-4" />
                {isNoMeal
                  ? selectedDates.length <= 1
                    ? `Mark as ${selectedRecipe!.title}`
                    : `Mark ${selectedDates.length} days as ${selectedRecipe!.title}`
                  : selectedDates.length <= 1
                    ? "Add meal"
                    : `Add to ${selectedDates.length} days`}
              </button>
            </div>
          </>
        ) : (
          /* ---- Step 1: choose a recipe ---- */
          // On phones everything below the search box scrolls, to leave room for the recipes.
          <div
            ref={scrollerRef}
            onTouchMove={() => (document.activeElement as HTMLElement | null)?.blur()} // hides the keyboard
            className="flex-1 min-h-0 flex flex-col overflow-y-auto overscroll-contain md:overflow-hidden"
          >
            {/* Controls */}
            <div className="sticky top-0 z-10 shrink-0 px-4 py-3 md:pt-4 bg-white dark:bg-zinc-900">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  ref={focusWithMouse}
                  autoComplete="off"
                  enterKeyHint="search"
                  aria-label="Search recipes"
                  placeholder="Name, ingredient or keyword…"
                  className="w-full pl-10 pr-3 py-2.5 border border-gray-100 dark:border-zinc-800 rounded-xl bg-white dark:bg-zinc-900 text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                  value={search}
                  onChange={(e) => {
                    warmSearchIndex();
                    setSearch(e.target.value);
                    scrollerRef.current?.scrollTo({ top: 0 });
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.currentTarget.blur(); // hides the phone keyboard
                  }}
                />
              </div>
            </div>
            <div className="shrink-0 px-4 pb-3 md:pb-4 flex flex-col gap-3 border-b border-gray-100 dark:border-zinc-800">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
                  {debounced
                    ? "Search results"
                    : showAll
                      ? "Suggestions · all recipes"
                      : `Suggestions · ${category}`}
                </span>
                <button
                  onClick={() => setShowAll((v) => !v)}
                  className="py-3 -my-3 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                >
                  {showAll ? `Filter to ${category}` : "Show all recipes"}
                </button>
              </div>
              <ProteinFilterChips
                options={proteinFilterOptions(proteinsByTag, showAll ? [] : [category])}
                selected={proteins}
                onChange={setProteins}
                className="flex-nowrap md:flex-wrap overflow-x-auto -mx-4 px-4 md:mx-0 md:px-0 [scrollbar-width:none]"
              />
              <div className={cn("flex gap-2", search && "hidden md:flex")}>
                <input
                  type="text"
                  placeholder="Custom meal / Skip meal"
                  className="flex-1 min-w-0 px-3 py-1.5 text-base md:text-sm border border-gray-100 dark:border-zinc-800 rounded-lg bg-gray-50 dark:bg-zinc-800/50 text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                  value={customMealText}
                  onChange={(e) => setCustomMealText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      setSelectedRecipe({ ...NO_MEAL_ITEM, title: customMealText.trim() || "No meal" });
                    }
                  }}
                />
                <button
                  onClick={() => setSelectedRecipe({ ...NO_MEAL_ITEM, title: customMealText.trim() || "No meal" })}
                  className="px-4 py-1.5 text-sm bg-gray-100 dark:bg-zinc-800 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-200 dark:hover:bg-zinc-700 font-medium transition-colors"
                >
                  Use
                </button>
              </div>
            </div>

            {/* List */}
            <div className="md:flex-1 md:min-h-0 md:overflow-y-auto p-2">
              {loading ? (
                <div className="flex items-center justify-center py-16 text-gray-400">
                  <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
                </div>
              ) : items.length === 0 ? (
                <div className="text-center py-12 px-4">
                  <p className="text-gray-500 dark:text-gray-400">No recipes found.</p>
                  {!showAll && (
                    <button
                      onClick={() => setShowAll(true)}
                      className="mt-3 text-blue-600 dark:text-blue-400 font-semibold hover:underline"
                    >
                      {debounced ? "Search all recipes" : "Show all recipes"}
                    </button>
                  )}
                </div>
              ) : (
                <ul className="flex flex-col gap-1">
                  {items.map((item) => (
                    <li key={item.id}>
                      <button
                        onClick={() => setSelectedRecipe(item)}
                        className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-zinc-800 transition-colors text-left"
                      >
                        <div className="w-14 h-14 shrink-0 rounded-lg overflow-hidden bg-gray-50 dark:bg-zinc-800 flex items-center justify-center">
                          <RecipePhoto recipe={item} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-medium text-gray-900 dark:text-gray-100 line-clamp-1">
                            {item.title}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            {item.tags.slice(0, 3).map((tag) => {
                              const styles = getTagStyles(tag);
                              return (
                                <span
                                  key={tag}
                                  className={cn(
                                    "px-2 py-0.5 rounded-full text-xs md:text-[10px] font-medium border",
                                    styles.bg,
                                    styles.text,
                                    styles.border,
                                    "dark:bg-opacity-10 dark:border-opacity-30",
                                  )}
                                >
                                  {tag}
                                </span>
                              );
                            })}
                            <ProteinBadge protein={item.main_protein} className="text-xs md:text-[11px]" />
                            <span className="text-xs md:text-[11px] italic text-gray-400">
                              {item.last_eaten
                                ? `Last: ${formatDayMonth(item.last_eaten)}`
                                : "Never made"}
                            </span>
                            {item.available_months &&
                              !isAvailableIn(item.available_months, monthOf(initialDate)) && (
                                <span className="px-2 py-0.5 rounded-full text-xs md:text-[10px] font-medium border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-400">
                                  Out of season · {formatMonths(item.available_months)}
                                </span>
                              )}
                          </div>
                          {item.match && <MatchDetails match={item.match} className="mt-1 text-xs md:text-[11px]" />}
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
