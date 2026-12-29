import {
  availabilityStatus,
  formatMonths,
  isAvailableIn,
  periodStart,
  seasonOf,
  shortName,
  type Season,
} from "@/lib/availability";
import { cn } from "@/lib/utils";
import SeasonIcon from "./SeasonIcon";

const SEASON_INK: Record<Season, string> = {
  winter: "text-[#2b6883] dark:text-[#86bdd6]",
  spring: "text-[#4d7f2c] dark:text-[#9ccb74]",
  summer: "text-[#b86f06] dark:text-[#eeb04a]",
  autumn: "text-[#ad4619] dark:text-[#e88a5c]",
};

// The curves where the tab meets the card.
const FOOT = "absolute bottom-0 h-[11px] w-[11px] text-white dark:text-zinc-900";

interface AvailabilityTabProps {
  months: number[];
  currentMonth: number;
}

/**
 * The months of a seasonal recipe, on a tab that rises from the card over the bottom of its
 * photo, like a divider in a box of recipe cards. Needs a positioned parent, and a card in
 * white / zinc-900.
 */
export default function AvailabilityTab({ months, currentMonth }: AvailabilityTabProps) {
  if (months.length === 0) return null;

  const available = isAvailableIn(months, currentMonth);
  const start = periodStart(months, currentMonth);
  const status = availabilityStatus(months, currentMonth);

  return (
    <div
      title={status}
      className="absolute -bottom-px left-4 flex max-w-[calc(100%-2rem)] items-center gap-2 whitespace-nowrap rounded-t-[11px] bg-white pl-3 pr-3.5 pt-1.5 font-hand text-[17px] leading-[1.45] text-gray-900 dark:bg-zinc-900 dark:text-gray-100"
    >
      <span className={cn(FOOT, "right-full bg-[radial-gradient(circle_11px_at_0_0,transparent_97%,currentColor)]")} />
      <span className={cn(FOOT, "left-full bg-[radial-gradient(circle_11px_at_100%_0,transparent_97%,currentColor)]")} />
      <SeasonIcon
        season={seasonOf(start)}
        className={cn(
          "h-[26px] w-[26px] shrink-0 overflow-visible",
          available ? SEASON_INK[seasonOf(start)] : "text-[#8b857a]",
        )}
      />
      <span className="truncate font-bold">{formatMonths(months)}</span>
      {!available && (
        <span aria-hidden="true" className="text-[15px] text-gray-500 dark:text-zinc-400">
          back in {shortName(start)}
        </span>
      )}
      <span className="sr-only">, {status}</span>
    </div>
  );
}
