"use client";

import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { getRecipes } from "@/lib/actions/recipes";
import { queryRecipes, warmSearchIndex } from "@/lib/search/client";
import type { RecipePage, SearchInfo, SearchSort, SortOption } from "@/lib/search/types";
import { currentMonth } from "@/lib/availability";
import { proteinFilterOptions, proteinsFor, type ProteinFilter, type ProteinsByTag } from "@/lib/protein";
import RecipeCard from "./RecipeCard";
import { ProteinFilterChips } from "./ProteinChips";
import { getTagStyles, cn } from "@/lib/utils";
import {
  saveRecipeListState,
  loadRecipeListState,
  clearRecipeListState,
  buildRecipeQueryString,
  parseRecipeSearchParams,
  RESET_RECIPES_EVENT,
} from "@/lib/recipe-session";
import { CalendarDays, ChevronDown, Loader2, Search, SlidersHorizontal, X, Users } from "lucide-react";

interface RecipeListProps {
  initialPage: RecipePage;
  categories?: string[];
  serverTags?: string[];
  proteinsByTag?: ProteinsByTag;
  initialFilters?: {
    search?: string;
    tags?: string[];
    sortBy?: SearchSort;
    onlyOurs?: boolean;
    availableNow?: boolean;
    proteins?: ProteinFilter[];
  };
}

const ITEMS_PER_PAGE = 15;
const SEARCH_DEBOUNCE_MS = 150; // searching is local, so this only spares re-rendering
const BUSY_DELAY_MS = 150; // quicker updates show no loading state, to avoid flicker

const sameProteins = (a: ProteinFilter[], b: ProteinFilter[]) =>
  a.length === b.length && a.every((protein) => b.includes(protein));

export default function RecipeList({
  initialPage,
  categories = [],
  serverTags = [],
  proteinsByTag = {},
  initialFilters,
}: RecipeListProps) {
  const initSearch = initialFilters?.search ?? "";
  const initTags = useMemo(() => initialFilters?.tags ?? [], [initialFilters?.tags]);
  const initSortBy = initialFilters?.sortBy ?? "recently_added";
  const initOnlyOurs = initialFilters?.onlyOurs ?? false;
  const initAvailableNow = initialFilters?.availableNow ?? false;
  const initProteins = useMemo(() => initialFilters?.proteins ?? [], [initialFilters?.proteins]);

  const [recipes, setRecipes] = useState(initialPage.recipes);
  const [searchInfo, setSearchInfo] = useState<SearchInfo | null>(initialPage.searchInfo);
  const [search, setSearch] = useState(initSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(initSearch);
  const [selectedTags, setSelectedTags] = useState<string[]>(initTags);
  // Searching has its own order (best match first), so browsing keeps the one picked there.
  const [browseSort, setBrowseSort] = useState<SortOption>(
    initSearch || initSortBy === "relevance" ? "recently_added" : initSortBy,
  );
  const [searchSort, setSearchSort] = useState<SearchSort>(initSearch ? initSortBy : "relevance");
  const isSearching = debouncedSearch !== "";
  const sortBy = isSearching ? searchSort : browseSort;
  const [onlyOurs, setOnlyOurs] = useState(initOnlyOurs);
  const [availableNow, setAvailableNow] = useState(initAvailableNow);
  const [proteins, setProteins] = useState<ProteinFilter[]>(initProteins);
  const [loading, setLoading] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [hasMore, setHasMore] = useState(initialPage.hasMore);
  const [offset, setOffset] = useState(initialPage.recipes.length);
  const [isRestoring, setIsRestoring] = useState(false);

  const isFirstRender = useRef(true);
  const isRestoringRef = useRef(false);
  const scrollYRef = useRef(0);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const latestRequest = useRef(0); // answers to older requests are ignored

  // Store last applied filters to prevent unwanted refetches during session restoration
  const prevFiltersRef = useRef({
    search: initSearch,
    tags: initTags,
    sortBy: initSortBy,
    onlyOurs: initOnlyOurs,
    availableNow: initAvailableNow,
    proteins: initProteins,
  });

  // Store restore target until rendered recipes are committed to the DOM
  const pendingRestoreRef = useRef<{
    targetY: number;
    targetRecipeId?: string | null;
    targetRecipeTop?: number | null;
    count: number;
  } | null>(null);

  // Keep refs in sync with latest state
  const recipesRef = useRef(recipes);
  const searchInfoRef = useRef(searchInfo);
  const debouncedSearchRef = useRef(debouncedSearch);
  const selectedTagsRef = useRef(selectedTags);
  const sortByRef = useRef(sortBy);
  const onlyOursRef = useRef(onlyOurs);
  const availableNowRef = useRef(availableNow);
  const proteinsRef = useRef(proteins);
  const offsetRef = useRef(offset);
  const hasMoreRef = useRef(hasMore);

  useEffect(() => {
    recipesRef.current = recipes;
    searchInfoRef.current = searchInfo;
    debouncedSearchRef.current = debouncedSearch;
    selectedTagsRef.current = selectedTags;
    sortByRef.current = sortBy;
    onlyOursRef.current = onlyOurs;
    availableNowRef.current = availableNow;
    proteinsRef.current = proteins;
    offsetRef.current = offset;
    hasMoreRef.current = hasMore;
  });

  // Track window scroll position and configure manual scroll restoration for Firefox / Chrome
  useEffect(() => {
    if (typeof window !== "undefined" && "scrollRestoration" in window.history) {
      window.history.scrollRestoration = "manual";
    }

    const handleScroll = () => {
      if (window.scrollY > 0) {
        scrollYRef.current = window.scrollY;
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Save state when interacting with a recipe card
  const handleCardInteraction = useCallback((e: React.MouseEvent | React.PointerEvent) => {
    if (typeof window === "undefined") return;
    const target = e.target as HTMLElement | null;
    const cardEl = target?.closest<HTMLAnchorElement>('a[id^="recipe-card-"]');

    let targetRecipeId: string | null = null;
    let targetRecipeTop: number | null = null;

    if (cardEl) {
      targetRecipeId = cardEl.id.replace("recipe-card-", "");
      targetRecipeTop = Math.round(cardEl.getBoundingClientRect().top);
    }

    const currentScrollY = scrollYRef.current > 0 ? scrollYRef.current : window.scrollY;

    saveRecipeListState({
      recipes: recipesRef.current,
      searchInfo: searchInfoRef.current,
      search: debouncedSearchRef.current,
      selectedTags: selectedTagsRef.current,
      sortBy: sortByRef.current,
      onlyOurs: onlyOursRef.current,
      availableNow: availableNowRef.current,
      proteins: proteinsRef.current,
      offset: offsetRef.current,
      hasMore: hasMoreRef.current,
      scrollY: currentScrollY,
      targetRecipeId,
      targetRecipeTop,
    });
  }, []);

  const applySort = useCallback((search: string, sort: SearchSort) => {
    if (search) setSearchSort(sort);
    else if (sort !== "relevance") setBrowseSort(sort);
  }, []);

  // Restore state from sessionStorage on initial client mount if returning to the same list view
  useEffect(() => {
    queueMicrotask(() => {
      const currentUrlSearch = typeof window !== "undefined" ? window.location.search : "";
      const urlFilters = parseRecipeSearchParams(currentUrlSearch);
      const cached = loadRecipeListState();

      if (cached) {
        const tagsMatch =
          cached.selectedTags.length === urlFilters.selectedTags.length &&
          cached.selectedTags.every((t) => urlFilters.selectedTags.includes(t));

        const filtersMatch =
          cached.search === urlFilters.search &&
          tagsMatch &&
          cached.sortBy === urlFilters.sortBy &&
          cached.onlyOurs === urlFilters.onlyOurs &&
          cached.availableNow === urlFilters.availableNow &&
          sameProteins(cached.proteins, urlFilters.proteins);

        if (filtersMatch) {
          isRestoringRef.current = true;
          setIsRestoring(true);

          prevFiltersRef.current = {
            search: cached.search,
            tags: cached.selectedTags,
            sortBy: cached.sortBy,
            onlyOurs: cached.onlyOurs,
            availableNow: cached.availableNow,
            proteins: cached.proteins,
          };

          pendingRestoreRef.current = {
            targetY: cached.scrollY,
            targetRecipeId: cached.targetRecipeId,
            targetRecipeTop: cached.targetRecipeTop,
            count: cached.recipes.length,
          };

          setRecipes(cached.recipes);
          setSearchInfo(cached.searchInfo ?? null);
          setSearch(cached.search);
          setDebouncedSearch(cached.search);
          setSelectedTags(cached.selectedTags);
          applySort(cached.search, cached.sortBy);
          setOnlyOurs(cached.onlyOurs);
          setAvailableNow(cached.availableNow);
          setProteins(cached.proteins);
          setOffset(cached.offset);
          setHasMore(cached.hasMore);
          scrollYRef.current = cached.scrollY;

          // Sync URL query string with restored filters
          const qs = buildRecipeQueryString({
            search: cached.search,
            tags: cached.selectedTags,
            sortBy: cached.sortBy,
            onlyOurs: cached.onlyOurs,
            availableNow: cached.availableNow,
            proteins: cached.proteins,
          });
          window.history.replaceState(null, "", `/recipes${qs}`);
          return;
        } else {
          // Discard stale cache if current URL has different filters
          clearRecipeListState();
        }
      }

      // If no valid cache and client URL differs from SSR initial filters, sync state
      if (urlFilters.hasFilter) {
        const ssrTags = initTags;
        const tagsDiffer =
          urlFilters.selectedTags.length !== ssrTags.length ||
          urlFilters.selectedTags.some((t) => !ssrTags.includes(t));
        const filtersDiffer =
          urlFilters.search !== initSearch ||
          tagsDiffer ||
          urlFilters.sortBy !== initSortBy ||
          urlFilters.onlyOurs !== initOnlyOurs ||
          urlFilters.availableNow !== initAvailableNow ||
          !sameProteins(urlFilters.proteins, initProteins);

        if (filtersDiffer) {
          setSearch(urlFilters.search);
          setDebouncedSearch(urlFilters.search);
          setSelectedTags(urlFilters.selectedTags);
          applySort(urlFilters.search, urlFilters.sortBy);
          setOnlyOurs(urlFilters.onlyOurs);
          setAvailableNow(urlFilters.availableNow);
          setProteins(urlFilters.proteins);
        }
      }
    });
  }, [initSearch, initTags, initSortBy, initOnlyOurs, initAvailableNow, initProteins, applySort]);

  // Execute scroll restoration once restored recipes are committed to the DOM
  useEffect(() => {
    if (!pendingRestoreRef.current) return;
    const { targetY, targetRecipeId, targetRecipeTop, count } = pendingRestoreRef.current;

    // Wait until recipes in state reach the expected count
    if (recipes.length < count) return;

    pendingRestoreRef.current = null;

    let frame = 0;
    const maxFrames = 6;

    const performScroll = () => {
      let applied = false;

      // 1. Position clicked card at exact viewport offset
      if (targetRecipeId) {
        const cardEl = document.getElementById(`recipe-card-${targetRecipeId}`);
        if (cardEl) {
          const cardTopInDoc = cardEl.getBoundingClientRect().top + window.scrollY;
          const desiredTop = targetRecipeTop ?? 100;
          const calculatedY = Math.max(0, cardTopInDoc - desiredTop);
          window.scrollTo({ top: calculatedY, behavior: "instant" });
          document.documentElement.scrollTop = calculatedY;
          applied = true;
        }
      }

      // 2. Fallback to pixel scroll target
      if (!applied && targetY > 0) {
        window.scrollTo({ top: targetY, behavior: "instant" });
        document.documentElement.scrollTop = targetY;
      }

      frame++;
      if (frame < maxFrames) {
        requestAnimationFrame(performScroll);
      } else {
        isRestoringRef.current = false;
        setIsRestoring(false);
      }
    };

    requestAnimationFrame(performScroll);
  }, [recipes]);

  const showFirstPage = useCallback((page: RecipePage) => {
    setRecipes(page.recipes);
    setSearchInfo(page.searchInfo);
    setOffset(page.recipes.length);
    setHasMore(page.hasMore);
  }, []);

  // Listen for reset events from header logo or nav
  useEffect(() => {
    const handleReset = async () => {
      isRestoringRef.current = false;
      setIsRestoring(false);
      pendingRestoreRef.current = null;
      clearRecipeListState();
      scrollYRef.current = 0;
      setSearch("");
      setDebouncedSearch("");
      setSelectedTags([]);
      setBrowseSort("recently_added");
      setSearchSort("relevance");
      setOnlyOurs(false);
      setAvailableNow(false);
      setProteins([]);
      window.history.replaceState(null, "", "/recipes");
      window.scrollTo({ top: 0, behavior: "smooth" });

      // This loads the list itself, so the filter effect should see nothing to do.
      prevFiltersRef.current = {
        search: "",
        tags: [],
        sortBy: "recently_added",
        onlyOurs: false,
        availableNow: false,
        proteins: [],
      };
      const request = ++latestRequest.current;
      setIsUpdating(true);
      setLoadFailed(false);
      try {
        const page = await getRecipes({ limit: ITEMS_PER_PAGE });
        if (request === latestRequest.current) showFirstPage(page);
      } catch (err) {
        console.error("Failed to reset recipe list:", err);
        if (request === latestRequest.current) setLoadFailed(true);
      } finally {
        if (request === latestRequest.current) setIsUpdating(false);
      }
    };

    window.addEventListener(RESET_RECIPES_EVENT, handleReset);
    return () => window.removeEventListener(RESET_RECIPES_EVENT, handleReset);
  }, [showFirstPage]);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search]);

  const changeSearch = useCallback((value: string) => {
    setSearch(value);
    if (!value.trim()) {
      setDebouncedSearch("");
      setSearchSort("relevance");
    }
  }, []);

  // "/" jumps to the search box, as on many sites.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable]")) return;
      e.preventDefault();
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Sync URL query string when active filters change
  useEffect(() => {
    if (isFirstRender.current || isRestoringRef.current) return;
    const qs = buildRecipeQueryString({
      search: debouncedSearch,
      tags: selectedTags,
      sortBy,
      onlyOurs,
      availableNow,
      proteins,
    });
    const targetUrl = `/recipes${qs}`;
    if (typeof window !== "undefined" && window.location.pathname + window.location.search !== targetUrl) {
      window.history.replaceState(null, "", targetUrl);
    }
  }, [debouncedSearch, selectedTags, sortBy, onlyOurs, availableNow, proteins, isRestoring]);

  // Handle user-initiated filter/sort changes. Runs again when a restore ends, to pick up
  // changes made during it.
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    if (isRestoringRef.current) {
      return;
    }

    const prev = prevFiltersRef.current;
    const tagsChanged =
      prev.tags.length !== selectedTags.length ||
      prev.tags.some((t, i) => t !== selectedTags[i]);
    const hasChanged =
      prev.search !== debouncedSearch ||
      tagsChanged ||
      prev.sortBy !== sortBy ||
      prev.onlyOurs !== onlyOurs ||
      prev.availableNow !== availableNow ||
      !sameProteins(prev.proteins, proteins);

    if (!hasChanged) return;

    prevFiltersRef.current = {
      search: debouncedSearch,
      tags: selectedTags,
      sortBy,
      onlyOurs,
      availableNow,
      proteins,
    };

    const request = ++latestRequest.current;
    const busyTimer = setTimeout(() => {
      if (request === latestRequest.current) setIsUpdating(true);
    }, BUSY_DELAY_MS);

    const refreshRecipes = async () => {
      try {
        const page = await queryRecipes({
          limit: ITEMS_PER_PAGE,
          search: debouncedSearch,
          tags: selectedTags,
          sortBy,
          includeOtherFamilies: !onlyOurs,
          availableIn: availableNow ? currentMonth() : undefined,
          proteins: proteinsFor(proteins),
        });
        if (request !== latestRequest.current) return;
        showFirstPage(page);
        setLoadFailed(false);
        scrollYRef.current = 0;

        // Save to session cache with scrollY: 0 since filters changed
        saveRecipeListState({
          recipes: page.recipes,
          searchInfo: page.searchInfo,
          search: debouncedSearch,
          selectedTags,
          sortBy,
          onlyOurs,
          availableNow,
          proteins,
          offset: page.recipes.length,
          hasMore: page.hasMore,
          scrollY: 0,
        });
      } catch (err) {
        console.error("Failed to load recipes:", err);
        if (request === latestRequest.current) setLoadFailed(true);
      } finally {
        clearTimeout(busyTimer);
        if (request === latestRequest.current) setIsUpdating(false);
      }
    };

    refreshRecipes();
  }, [debouncedSearch, selectedTags, sortBy, onlyOurs, availableNow, proteins, isRestoring, showFirstPage]);

  const loadMore = useCallback(async () => {
    if (loading || !hasMore || isRestoringRef.current) return;

    const request = latestRequest.current;
    setLoading(true);
    try {
      const page = await queryRecipes({
        limit: ITEMS_PER_PAGE,
        offset: offsetRef.current,
        search: debouncedSearchRef.current,
        tags: selectedTagsRef.current,
        sortBy: sortByRef.current,
        includeOtherFamilies: !onlyOursRef.current,
        availableIn: availableNowRef.current ? currentMonth() : undefined,
        proteins: proteinsFor(proteinsRef.current),
      });
      // The filters changed meanwhile: this page belongs to another list.
      if (request !== latestRequest.current) return;

      setRecipes((prev) => {
        const existingIds = new Set(prev.map((r) => r.id));
        const uniqueNext = page.recipes.filter((r) => !existingIds.has(r.id));
        return [...prev, ...uniqueNext];
      });
      setOffset((prev) => prev + page.recipes.length);
      setHasMore(page.hasMore);
    } catch (err) {
      console.error("Failed to load more recipes:", err);
    } finally {
      setLoading(false);
    }
  }, [loading, hasMore]);

  // Sentinel Intersection Observer for Infinite Scroll. Set up anew after every page (offset):
  // it only reports changes, so a sentinel that stays in view would not trigger again.
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMore || loading || isUpdating || isRestoring) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadMore();
        }
      },
      { rootMargin: "400px" }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, offset, loading, isUpdating, isRestoring, loadMore]);

  const allTags = useMemo(() => {
    const otherTags = serverTags.filter((t) => !categories.includes(t));
    return [...categories, ...otherTags];
  }, [serverTags, categories]);

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  const clearFilters = () => {
    scrollYRef.current = 0;
    changeSearch("");
    setSelectedTags([]);
    setOnlyOurs(false);
    setAvailableNow(false);
    setProteins([]);
    clearRecipeListState();
    window.history.replaceState(null, "", "/recipes");
  };

  // Keeps the search, unlike clearFilters.
  const searchEverything = () => {
    setSelectedTags([]);
    setOnlyOurs(false);
    setAvailableNow(false);
    setProteins([]);
  };

  // On phones the filters are behind a button, which shows how many are on.
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterCount = selectedTags.length + proteins.length + Number(onlyOurs) + Number(availableNow);

  // Offered once a meal is picked, to keep the panel short.
  const showProteinFilter = proteins.length > 0 || selectedTags.some((t) => categories.includes(t));

  return (
    <div>
      <div className="flex flex-col md:flex-row gap-4 mb-4">
        <div className="flex-grow min-w-0 relative">
          {isUpdating ? (
            <Loader2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-blue-500 animate-spin" />
          ) : (
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          )}
          <input
            ref={searchInputRef}
            type="text"
            role="searchbox"
            aria-label="Search recipes"
            autoComplete="off"
            autoCapitalize="none"
            enterKeyHint="search"
            placeholder="Name, ingredient or keyword…"
            className="w-full pl-10 pr-10 py-2.5 border border-gray-100 dark:border-zinc-800 rounded-xl bg-white dark:bg-zinc-900 text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-sm"
            value={search}
            onFocus={warmSearchIndex}
            onChange={(e) => changeSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                if (search) changeSearch("");
                else e.currentTarget.blur();
              } else if (e.key === "Enter") {
                e.currentTarget.blur(); // results are already there; hides the phone keyboard
              }
            }}
          />
          {search && (
            <button 
              onClick={() => {
                changeSearch("");
                searchInputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="absolute right-1 md:right-3 top-1/2 -translate-y-1/2 p-3 md:p-1 hover:bg-gray-100 dark:hover:bg-zinc-800 rounded-full text-gray-400"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <div className="flex flex-wrap md:flex-nowrap md:shrink-0 items-center gap-3">
          <button
            type="button"
            onClick={() => setFiltersOpen((open) => !open)}
            aria-expanded={filtersOpen}
            className={cn(
              "md:hidden flex items-center gap-2 px-3.5 py-2.5 border rounded-xl font-medium transition-all shadow-sm",
              filterCount > 0
                ? "bg-blue-50/70 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800"
                : "bg-white dark:bg-zinc-900 text-gray-600 dark:text-gray-400 border-gray-100 dark:border-zinc-800",
            )}
          >
            <SlidersHorizontal className="w-4 h-4 shrink-0" />
            Filters
            {filterCount > 0 && (
              <span className="min-w-5 px-1.5 rounded-full bg-blue-600 text-white text-xs leading-5 text-center">
                {filterCount}
              </span>
            )}
            <ChevronDown className={cn("w-4 h-4 shrink-0 transition-transform", filtersOpen && "rotate-180")} />
          </button>

          <label
            className={cn(
              "order-last md:order-none items-center gap-2 px-3.5 py-2.5 border rounded-xl text-sm font-medium transition-all shadow-sm cursor-pointer select-none whitespace-nowrap",
              filtersOpen ? "flex" : "hidden md:flex",
              onlyOurs
                ? "bg-blue-50/70 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800"
                : "bg-white dark:bg-zinc-900 text-gray-600 dark:text-gray-400 border-gray-100 dark:border-zinc-800 hover:text-gray-900 dark:hover:text-gray-200"
            )}
            title={onlyOurs ? "Showing only your family's recipes (click to show all)" : "Show only your family's recipes"}
          >
            <input
              type="checkbox"
              checked={onlyOurs}
              onChange={(e) => setOnlyOurs(e.target.checked)}
              className="w-4 h-4 rounded border-gray-300 dark:border-zinc-700 text-blue-600 focus:ring-blue-500 bg-gray-50 dark:bg-zinc-800 cursor-pointer"
            />
            <Users className="w-4 h-4 text-gray-400 dark:text-gray-500 shrink-0" />
            <span>Only ours</span>
          </label>

          <label
            className={cn(
              "order-last md:order-none items-center gap-2 px-3.5 py-2.5 border rounded-xl text-sm font-medium transition-all shadow-sm cursor-pointer select-none whitespace-nowrap",
              filtersOpen ? "flex" : "hidden md:flex",
              availableNow
                ? "bg-blue-50/70 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800"
                : "bg-white dark:bg-zinc-900 text-gray-600 dark:text-gray-400 border-gray-100 dark:border-zinc-800 hover:text-gray-900 dark:hover:text-gray-200"
            )}
            title={availableNow ? "Showing only recipes you can prepare this month (click to show all)" : "Show only recipes you can prepare this month"}
          >
            <input
              type="checkbox"
              checked={availableNow}
              onChange={(e) => setAvailableNow(e.target.checked)}
              className="w-4 h-4 rounded border-gray-300 dark:border-zinc-700 text-blue-600 focus:ring-blue-500 bg-gray-50 dark:bg-zinc-800 cursor-pointer"
            />
            <CalendarDays className="w-4 h-4 text-gray-400 dark:text-gray-500 shrink-0" />
            <span>Available now</span>
          </label>

          <div className="relative min-w-[160px] flex-1 md:flex-none">
            <select
              className="w-full appearance-none pl-3.5 pr-8 md:pl-4 md:pr-10 py-2.5 border border-gray-100 dark:border-zinc-800 rounded-xl bg-white dark:bg-zinc-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-sm cursor-pointer"
              value={sortBy}
              onChange={(e) => applySort(debouncedSearch, e.target.value as SearchSort)}
              aria-label="Sort recipes"
            >
              {isSearching && <option value="relevance">Best Match</option>}
              <option value="recently_added">Recently Added</option>
              <option value="recently_cooked">Recently Cooked</option>
              <option value="alphabetical">Alphabetical</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          </div>
        </div>
      </div>

      {allTags.length > 0 && (
        <div
          className={cn(
            "flex-wrap gap-2",
            filtersOpen ? "flex" : "hidden md:flex",
            !showProteinFilter && "mb-6 md:mb-8",
          )}
        >
          {allTags.map((tag) => {
            const isSelected = selectedTags.includes(tag);
            const styles = getTagStyles(tag);
            return (
              <button
                key={tag}
                onClick={() => toggleTag(tag)}
                className={cn(
                  "min-h-9 md:min-h-0 px-3.5 py-1.5 rounded-full text-xs font-medium border transition-all font-sans",
                  isSelected
                    ? `${styles.bg} ${styles.text} ${styles.border} shadow-sm scale-105 dark:bg-opacity-20`
                    : "bg-gray-50 dark:bg-zinc-800/50 text-gray-500 dark:text-gray-400 border-gray-100 dark:border-zinc-800 hover:bg-white dark:hover:bg-zinc-800 hover:text-gray-900 dark:hover:text-gray-200"
                )}
              >
                {tag}
              </button>
            );
          })}
          {(selectedTags.length > 0 || search || onlyOurs || availableNow || proteins.length > 0) && (
            <button
              onClick={clearFilters}
              className="min-h-9 md:min-h-0 px-3 py-1.5 rounded-full text-xs font-bold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors"
            >
              Clear filters
            </button>
          )}
        </div>
      )}

      {showProteinFilter && (
        <div className={cn("mt-3 mb-6 md:mb-8", !filtersOpen && "hidden md:block")}>
          <ProteinFilterChips
            options={proteinFilterOptions(proteinsByTag, selectedTags)}
            selected={proteins}
            onChange={setProteins}
          />
        </div>
      )}

      {loadFailed ? (
        <p role="alert" className="text-center py-24 text-gray-500 dark:text-gray-400">
          The recipes could not be loaded. Check your connection and try again.
        </p>
      ) : (
        <div className={cn("transition-opacity", isUpdating && "opacity-50")} aria-busy={isUpdating}>
          <SearchSummary
            info={searchInfo}
            search={debouncedSearch}
            onSearchEverything={searchEverything}
          />

          <div 
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
            onClickCapture={handleCardInteraction}
            onPointerDownCapture={handleCardInteraction}
          >
            {recipes.length === 0 ? (
              <div className="col-span-full text-center py-24 bg-gray-50/50 dark:bg-zinc-900/30 rounded-3xl border border-dashed border-gray-200 dark:border-zinc-800">
                <p className="text-gray-500 dark:text-gray-400 text-lg">
                  {isSearching ? `Nothing found for “${debouncedSearch}”.` : "No recipes found matching your criteria."}
                </p>
                {isSearching && !searchInfo?.totalUnfiltered && (
                  <p className="mt-2 text-sm text-gray-400 dark:text-gray-500">
                    Check the spelling, or try fewer or more general words.
                  </p>
                )}
                <button 
                  onClick={clearFilters}
                  className="mt-4 text-blue-600 dark:text-blue-400 font-semibold hover:underline"
                >
                  Clear all filters and search again
                </button>
              </div>
            ) : (
              recipes.map((recipe) => (
                <RecipeCard key={recipe.id} recipe={recipe} />
              ))
            )}
          </div>

          {/* Sentinel element for infinite scroll */}
          {hasMore && <div ref={sentinelRef} className="h-4 w-full pointer-events-none" />}

          {hasMore && (
            <div className="flex justify-center mt-12 mb-8">
              <div className="flex items-center gap-3 px-6 py-3 bg-white dark:bg-zinc-900 border border-gray-100 dark:border-zinc-800 rounded-full shadow-sm">
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
                    <span className="text-sm font-medium text-gray-500 dark:text-gray-400">Loading more deliciousness...</span>
                  </>
                ) : (
                  <span className="text-sm font-medium text-gray-400 dark:text-gray-500">Scroll for more</span>
                )}
              </div>
            </div>
          )}
          
          {!hasMore && recipes.length > 0 && !isSearching && (
            <div className="flex justify-center mt-12 mb-8">
              <p className="text-sm font-medium text-gray-400 dark:text-gray-500 italic">
                You&apos;ve reached the end of the cookbook ✨
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface SearchSummaryProps {
  info: SearchInfo | null;
  search: string;
  onSearchEverything: () => void;
}

/** How many recipes were found, and whether the search had to be relaxed. */
function SearchSummary({ info, search, onSearchEverything }: SearchSummaryProps) {
  const active = info !== null && search !== "";
  const hidden = active ? info.totalUnfiltered - info.total : 0;
  const count = (n: number) => `${n} ${n === 1 ? "recipe" : "recipes"}`;

  let text = "";
  if (active && info.total > 0) {
    if (info.mode === "similar") text = `No exact match for “${search}”. Showing ${count(info.total)} with similar words.`;
    else if (info.mode === "partial") text = `No recipe has all of “${search}”. Showing ${count(info.total)} with some of the words.`;
    else text = count(info.total);
  }

  // Always rendered, so that screen readers announce changes.
  return (
    <div role="status" className={cn("text-sm text-gray-500 dark:text-gray-400", active && "mb-4")}>
      {text}
      {hidden > 0 && (
        <>
          {text && " · "}
          <button
            onClick={onSearchEverything}
            className="font-semibold text-blue-600 dark:text-blue-400 hover:underline"
          >
            {count(hidden)} hidden by your filters. Show all
          </button>
        </>
      )}
    </div>
  );
}
