"use client";

import { PROTEINS, PROTEIN_LABELS, type Protein, type ProteinFilter } from "@/lib/protein";
import { cn } from "@/lib/utils";
import { ProteinIcon } from "./ProteinBadge";

const chip = (active: boolean) =>
  cn(
    "flex items-center gap-1.5 shrink-0 min-h-9 md:min-h-0 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors",
    active
      ? "bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 border-gray-900 dark:border-gray-100"
      : "bg-gray-50 dark:bg-zinc-800/50 text-gray-600 dark:text-gray-400 border-gray-100 dark:border-zinc-800 hover:text-gray-900 dark:hover:text-gray-200",
  );

interface ProteinFilterChipsProps {
  options: ProteinFilter[];
  selected: ProteinFilter[];
  onChange: (selected: ProteinFilter[]) => void;
  className?: string;
}

/** Filters recipes by main protein. Several picked = any of them. */
export function ProteinFilterChips({ options, selected, onChange, className }: ProteinFilterChipsProps) {
  // What is picked stays visible, so that it can be switched off.
  const shown = (["vegetarian", ...PROTEINS] as const).filter(
    (protein) => options.includes(protein) || selected.includes(protein),
  );
  if (shown.length === 0) return null;

  return (
    <div role="group" aria-label="Filter by main protein" className={cn("flex flex-wrap gap-1.5", className)}>
      {shown.map((protein) => {
        const active = selected.includes(protein);
        return (
          <button
            key={protein}
            type="button"
            aria-pressed={active}
            onClick={() =>
              onChange(active ? selected.filter((p) => p !== protein) : [...selected, protein])
            }
            className={chip(active)}
          >
            <ProteinIcon protein={protein} />
            {PROTEIN_LABELS[protein]}
          </button>
        );
      })}
    </div>
  );
}

interface ProteinPickerProps {
  protein: Protein | null;
  onChange: (protein: Protein | null) => void;
}

/** Picks the main protein of a recipe: one or none. */
export function ProteinPicker({ protein, onChange }: ProteinPickerProps) {
  return (
    <div role="group" aria-label="Main protein" className="flex flex-wrap gap-2">
      <button type="button" aria-pressed={protein === null} onClick={() => onChange(null)} className={chip(protein === null)}>
        None
      </button>
      {PROTEINS.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={protein === option}
          onClick={() => onChange(option)}
          className={chip(protein === option)}
        >
          <ProteinIcon protein={option} />
          {PROTEIN_LABELS[option]}
        </button>
      ))}
    </div>
  );
}
