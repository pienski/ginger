import { Bean, Beef, Drumstick, Egg, Fish, Leaf, Milk, type LucideProps } from "lucide-react";
import type { ComponentType } from "react";

import { PROTEIN_LABELS, type Protein, type ProteinFilter } from "@/lib/protein";
import { cn } from "@/lib/utils";

/** A block of tofu, drawn to match the Lucide icons, which have none. */
function TofuIcon({ className }: LucideProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M3 10.5 8 6h13l-5 4.5z" />
      <path d="M3 10.5V18h13v-7.5" />
      <path d="m16 18 5-4.5V6" />
      <path d="M7 14h.01M11.5 15h.01" />
    </svg>
  );
}

const ICONS: Record<ProteinFilter, ComponentType<LucideProps>> = {
  vegetarian: Leaf,
  meat: Beef,
  poultry: Drumstick,
  fish: Fish,
  tofu: TofuIcon,
  legumes: Bean,
  eggs: Egg,
  dairy: Milk,
};

export function ProteinIcon({ protein, className }: { protein: ProteinFilter; className?: string }) {
  const Icon = ICONS[protein];
  return <Icon className={cn("w-3.5 h-3.5 shrink-0", className)} aria-hidden="true" />;
}

/** The main protein as icon and name. Grey on purpose: the coloured pills are for tags. */
export default function ProteinBadge({
  protein,
  className,
}: {
  protein: Protein | null | undefined;
  className?: string;
}) {
  if (!protein) return null;
  return (
    <span
      title="Main protein"
      className={cn(
        "inline-flex items-center gap-1 text-xs font-medium text-gray-500 dark:text-gray-400",
        className,
      )}
    >
      <ProteinIcon protein={protein} />
      {PROTEIN_LABELS[protein]}
    </span>
  );
}
