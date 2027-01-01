"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, Plus, FileText, Keyboard } from "lucide-react";
import { cn } from "@/lib/utils";

export default function AddRecipeDropdown() {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const pointerType = useRef("");

  // Touch screens have no "mouse leave": close on a tap anywhere else.
  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) setIsOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [isOpen]);

  return (
    <div 
      ref={containerRef}
      className="relative"
      onPointerEnter={(e) => e.pointerType === "mouse" && setIsOpen(true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && setIsOpen(false)}
    >
      <button
        type="button"
        aria-expanded={isOpen}
        onPointerDown={(e) => {
          pointerType.current = e.pointerType;
        }}
        onClick={() => {
          // With a mouse, hovering has opened it already.
          if (pointerType.current !== "mouse") setIsOpen((open) => !open);
          pointerType.current = "";
        }}
        className={cn(
          "bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 transition-colors flex items-center gap-2",
          isOpen && "rounded-b-none"
        )}
      >
        <Plus size={18} />
        Add Recipe
        <ChevronDown size={16} className={cn("transition-transform", isOpen && "rotate-180")} />
      </button>

      {isOpen && (
        <div className="absolute right-0 w-48 bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-md shadow-lg z-50 overflow-hidden rounded-tr-none">
          <Link
            href="/recipes/new?mode=import"
            className="flex items-center gap-3 px-4 py-3 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-zinc-800 transition-colors"
          >
            <FileText size={16} className="text-blue-500 dark:text-blue-400" />
            Paste Text (AI)
          </Link>
          <Link
            href="/recipes/new?mode=manual"
            className="flex items-center gap-3 px-4 py-3 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-zinc-800 border-t border-gray-100 dark:border-zinc-800 transition-colors"
          >
            <Keyboard size={16} className="text-gray-400 dark:text-gray-500" />
            Manual Form
          </Link>
        </div>
      )}
    </div>
  );
}
