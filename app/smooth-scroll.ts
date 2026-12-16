import Lenis from "lenis";
import { useEffect } from "react";

// One driver for the mobile page, the desktop reading pane and portalled dialogs.
// Lenis adopts each nested scroll area on its first wheel gesture.
export function useSmoothScroll() {
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let driver: Lenis | undefined;
    function configure() {
      driver?.destroy();
      driver = reduced.matches
        ? undefined
        : new Lenis({
            autoRaf: true,
            allowNestedScroll: "smooth",
            // Lists change height when filters, stories and pagination change.
            naiveDimensions: true,
            lerp: 0.14,
            syncTouch: false,
            prevent: (node) =>
              node.matches("textarea, select, [data-slot=dialog-overlay]"),
          });
    }
    configure();
    reduced.addEventListener("change", configure);
    return () => {
      reduced.removeEventListener("change", configure);
      driver?.destroy();
    };
  }, []);
}

export function resetReadingPosition(pane: HTMLElement | null) {
  Lenis.get(document.documentElement)?.reset();
  if (pane) {
    pane.scrollTop = 0;
    Lenis.get(pane)?.reset();
  }
}
