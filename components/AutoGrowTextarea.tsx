"use client";

import { useLayoutEffect, useRef } from "react";

/** A textarea as tall as its text, so that long text is not scrolled inside a small box. */
export default function AutoGrowTextarea(props: React.ComponentProps<"textarea">) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const textarea = ref.current;
    if (!textarea) return;
    const fit = () => {
      textarea.style.height = "auto";
      const borders = textarea.offsetHeight - textarea.clientHeight;
      textarea.style.height = `${textarea.scrollHeight + borders}px`;
    };
    fit();
    // Turning the phone changes how the text wraps.
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [props.value]);

  return <textarea ref={ref} {...props} />;
}
