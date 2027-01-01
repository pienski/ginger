import { MONTH_NAMES, seasonOf, type Season } from "@/lib/availability";
import { cn } from "@/lib/utils";

export const SEASON_FILL: Record<Season, string> = {
  winter: "bg-sky-400 dark:bg-sky-500",
  spring: "bg-emerald-400 dark:bg-emerald-500",
  summer: "bg-amber-400 dark:bg-amber-500",
  autumn: "bg-orange-500 dark:bg-orange-600",
};

interface MonthStripProps {
  months: number[];
  currentMonth: number;
  className?: string;
}

/** The year as twelve bars, with the available months in the colours of their seasons. */
export default function MonthStrip({ months, currentMonth, className }: MonthStripProps) {
  return (
    <div className={cn("grid grid-cols-12 gap-1", className)} aria-hidden="true">
      {MONTH_NAMES.map((name, i) => {
        const month = i + 1;
        const isCurrent = month === currentMonth;
        return (
          <div key={name} title={name} className="flex flex-col items-center gap-1">
            <span
              className={cn(
                "h-2 w-full rounded-full",
                months.includes(month) ? SEASON_FILL[seasonOf(month)] : "bg-gray-100 dark:bg-zinc-800",
              )}
            />
            <span
              className={cn(
                "flex h-5 w-5 md:h-4 md:w-4 items-center justify-center rounded-full text-xs md:text-[10px] leading-none",
                isCurrent
                  ? "bg-gray-900 dark:bg-gray-100 font-bold text-white dark:text-gray-900"
                  : "font-medium text-gray-400 dark:text-gray-500",
              )}
            >
              {name[0]}
            </span>
          </div>
        );
      })}
    </div>
  );
}
