"use client";

import { Children, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useI18n } from "@/i18n/client";
import { useSmoothScroll } from "@/components/motion/MotionProvider";

/**
 * A grid that, on phones only (below 640px), starts with a first batch of items and adds the next batch each time
 * "View more" is tapped. The items are split into `steps` equal batches, so it takes `steps - 1` taps to show
 * everything; then "View less" folds it back and scrolls to the top of the grid. On wider screens every item shows.
 * All items are in the page from the start (hidden with CSS), so nothing extra loads and search engines see them all.
 */
export function RevealGrid({ children, className, steps = 5 }: { children: ReactNode; className?: string; steps?: number }) {
  const { t } = useI18n();
  const { scrollTo } = useSmoothScroll();
  const items = Children.toArray(children);
  const batch = Math.max(1, Math.ceil(items.length / steps));
  const [shown, setShown] = useState(batch);
  const top = useRef<HTMLDivElement>(null);
  const all = shown >= items.length;
  const left = items.length - shown;

  const less = () => {
    flushSync(() => setShown(batch));
    // The list just got much shorter: if its heading is now above the screen, jump back to it (below the sticky header).
    const el = top.current?.closest("section") ?? top.current;
    if (el && el.getBoundingClientRect().top < 0) scrollTo(el, { immediate: true });
  };

  return (
    <div ref={top}>
      <div className={className}>
        {items.map((item, i) => (
          <div key={i} className={`grid ${i >= shown ? "max-sm:hidden" : ""}`}>
            {item}
          </div>
        ))}
      </div>
      {items.length > batch && (
        <div className="mt-5 flex justify-center gap-3 sm:hidden">
          {!all && (
            <button type="button" onClick={() => setShown((n) => Math.min(items.length, n + batch))} className="btn-primary min-h-11">
              {t("View more")} <span className="opacity-75">({left})</span>
              <ChevronDown aria-hidden className="h-4 w-4" />
            </button>
          )}
          {shown > batch && (
            <button type="button" onClick={less} className="btn-ghost min-h-11">
              {t("View less")}
              <ChevronUp aria-hidden className="h-4 w-4" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
