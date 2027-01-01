"use client";

import { useRef, useState } from "react";

/**
 * Shows a title in full while the mouse is over it, if line-clamp cuts it off. Put `titleRef`
 * on the clamped text, `hover` on a positioned parent, and <FullTitle> inside that parent.
 */
export function useFullTitle<T extends HTMLElement>() {
  const titleRef = useRef<T>(null);
  const [isShown, setIsShown] = useState(false);

  const hover = {
    onPointerEnter: (e: React.PointerEvent) => {
      const title = titleRef.current;
      setIsShown(e.pointerType === "mouse" && !!title && title.scrollHeight > title.clientHeight);
    },
    onPointerLeave: () => setIsShown(false),
  };

  return { titleRef, hover, isShown };
}

// Hidden from screen readers: they read the whole title anyway.
export function FullTitle({ children }: { children: React.ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute bottom-full inset-x-0 z-20 mb-1 rounded-md bg-gray-900 dark:bg-zinc-700 px-2.5 py-1.5 text-xs font-medium text-white shadow-lg"
    >
      {children}
    </span>
  );
}
