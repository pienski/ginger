import type { ReactNode } from "react";

import type { Season } from "@/lib/availability";

const DRAWINGS: Record<Season, ReactNode> = {
  // Snowdrop
  spring: (
    <>
      <path d="M11 30C10.5 21 11.5 11 16.5 6.5C19.5 4 22.8 5 23.2 8.6" />
      <path d="M22 10.2C22 8.3 24.6 8.3 24.6 10.2C24.6 11.8 22 11.8 22 10.2z" />
      <path d="M23 11.7C19 14 17.3 18.5 18.7 23C21.5 21.5 23.3 17 23.3 11.7C23.6 17 25.4 20.8 28.3 22C29.3 17.8 27.5 13.6 23.6 11.7" />
      <path d="M11 30C6.8 24.5 4.8 17.5 5.8 11C9 15.5 11 22.5 11 30M8 17C9 20 9.8 23 10.3 26" />
    </>
  ),
  // Camomile
  summer: (
    <>
      <path d="M14.5 31C15.6 25.5 16 20.5 16 15.5" />
      <path d="M11.4 11.6C11.8 6.8 20 6.6 20.7 11.3C18.2 13.3 13.9 13.4 11.4 11.6z" />
      <path d="M11.5 11.9C7.5 12 4.7 14.7 4.3 18C8 18 11.5 16 13.2 13M13.3 13.2C11.3 15.8 10.8 18.8 12 21.3C14.7 19.5 16 16.5 15.8 13.5M16.6 13.5C16.7 16.7 18.2 19.2 20.8 20.6C21.7 18 20.9 15 19 12.9M19.2 12.8C21.2 15.3 24.5 17 28 16.6C27.2 13.5 24.3 11.5 20.7 11.5" />
      <path d="M15.2 26C12.3 26.3 9.8 25 8.6 22.8M15.5 24C17.8 24.2 20 23.2 21.3 21.5" />
      <path d="M14.2 10.3v.1M16.2 9.3v.1M18 10.4v.1" />
    </>
  ),
  // Acorn
  autumn: (
    <g transform="rotate(22 16 16)">
      <path d="M7.7 13.3C7.5 7.3 24.3 7 24.4 13.1C20 15.6 12 15.7 7.7 13.3z" />
      <path d="M16 8.7C15.7 6 16.7 4 18.6 3" />
      <path d="M9.3 14.3C9 20.5 12 25.5 15.8 27.6C16 28.3 16.1 28.8 16.2 29.5C16.5 28.8 16.5 28.2 16.7 27.5C20.5 25 23 20.3 22.7 14.2" />
      <path
        strokeWidth="0.8"
        d="M11 10.2L14 14.7M14.7 9L18 14.7M18.7 9.2L21.5 13.7M14 9.2L10.7 13.9M18 8.9L14.6 14.7M21.5 10.4L18.5 14.5"
      />
      <path strokeWidth="0.9" d="M19.9 17.5C19.7 20.2 18.7 22.5 17.3 24.3M17.7 17.8C17.5 19.3 17.1 20.5 16.5 21.7" />
    </g>
  ),
  // Fir twig
  winter: (
    <>
      <path d="M6 29Q11 18 25 4" />
      <path d="M6.5 18L8.4 24.5L14.9 23M8.2 14.7L9.9 21.9L17.2 20.7M10.6 13.4L11.7 19.3L17.7 18.5M12.7 10.1L13.7 16.6L20.3 16" />
      <path d="M15.3 8.6L16 13.8L21.2 13.5M17.9 5.3L18.4 11L24.1 10.9M20.7 3.5L21 8.1L25.6 8.1M23.7 0.2L23.9 5.1L28.8 5.2" />
    </>
  ),
};

/** A plant of the season, drawn in pen and ink in a single colour (`currentColor`). */
export default function SeasonIcon({ season, className }: { season: Season; className?: string }) {
  return (
    <svg
      viewBox="0 -1 33 33"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {DRAWINGS[season]}
    </svg>
  );
}
