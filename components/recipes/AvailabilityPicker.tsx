"use client";

import { useState } from "react";
import {
  MONTH_NAMES,
  SEASONS,
  formatMonths,
  normalizeMonths,
  seasonOf,
} from "@/lib/availability";
import { cn } from "@/lib/utils";
import { SEASON_FILL } from "./MonthStrip";

interface AvailabilityPickerProps {
  months: number[]; // empty = all year
  onChange: (months: number[]) => void;
}

/**
 * Picks the months a recipe can be prepared in. With nothing picked it is available all
 * year, so the first tap narrows it down to that month or season.
 */
export default function AvailabilityPicker({ months, onChange }: AvailabilityPickerProps) {
  const [open, setOpen] = useState(months.length > 0);
  const isAllYear = months.length === 0;

  const toggle = (group: number[]) => {
    const allPicked = group.every((m) => months.includes(m));
    onChange(
      normalizeMonths(
        allPicked ? months.filter((m) => !group.includes(m)) : [...months, ...group],
      ),
    );
  };

  const chip = (active: boolean) =>
    cn(
      "flex items-center gap-1.5 min-h-9 md:min-h-0 px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors",
      active
        ? "bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 border-gray-900 dark:border-gray-100"
        : "bg-gray-50 dark:bg-zinc-800/50 text-gray-600 dark:text-gray-400 border-gray-100 dark:border-zinc-800 hover:text-gray-900 dark:hover:text-gray-200",
    );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-gray-600 dark:text-gray-400" aria-live="polite">
          <span className="font-semibold text-gray-900 dark:text-gray-100">{formatMonths(months)}</span>
          {isAllYear && open && " · pick the months to limit it"}
        </p>
        {(isAllYear || !open) && (
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            className="py-2 -my-2 text-sm font-semibold text-blue-600 dark:text-blue-400 hover:underline"
          >
            {open ? "Close" : "Adjust"}
          </button>
        )}
      </div>

      {open && (
        <>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => onChange([])} aria-pressed={isAllYear} className={chip(isAllYear)}>
              All year
            </button>
            {SEASONS.map((season) => {
              const active = season.months.every((m) => months.includes(m));
              return (
                <button
                  key={season.id}
                  type="button"
                  onClick={() => toggle(season.months)}
                  aria-pressed={active}
                  className={chip(active)}
                >
                  <span className={cn("h-2 w-2 rounded-full", SEASON_FILL[season.id])} />
                  {season.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-6 sm:grid-cols-12 gap-1.5">
            {MONTH_NAMES.map((name, i) => {
              const month = i + 1;
              const picked = months.includes(month);
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => toggle([month])}
                  aria-label={name}
                  aria-pressed={picked}
                  className={cn(
                    "flex flex-col items-center gap-2 rounded-lg border px-1 pt-2.5 pb-2 text-xs transition-colors",
                    picked
                      ? "border-gray-300 dark:border-zinc-600 bg-white dark:bg-zinc-800 font-semibold text-gray-900 dark:text-gray-100 shadow-sm"
                      : "border-gray-100 dark:border-zinc-800 font-medium text-gray-400 dark:text-gray-500 hover:border-gray-300 dark:hover:border-zinc-600 hover:text-gray-700 dark:hover:text-gray-300",
                  )}
                >
                  {name.slice(0, 3)}
                  <span
                    className={cn(
                      "h-1.5 w-full max-w-8 rounded-full transition-opacity",
                      SEASON_FILL[seasonOf(month)],
                      !picked && (isAllYear ? "opacity-40" : "opacity-10"),
                    )}
                  />
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
