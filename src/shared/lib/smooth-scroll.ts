import Lenis from "lenis";
import "lenis/dist/lenis.css";

/**
 * Smooths page scrolling with Lenis and lets in-page links scroll to their
 * section without adding a hash to the URL. Visitors who prefer reduced motion
 * keep native scrolling and jump straight to the section.
 */
export function createSmoothScroll(): void {
  const prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  const lenis = prefersReducedMotion ? null : new Lenis({ autoRaf: true });

  document.addEventListener("click", (event) => {
    // Leaves new-tab clicks, and clicks already handled, to the browser.
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;

    const link = (event.target as Element).closest<HTMLAnchorElement>(
      'a[href^="#"]',
    );
    if (!link) return;
    event.preventDefault();

    const section = document.getElementById(link.hash.slice(1));
    if (!section) return;

    // Keyboard and screen reader users continue from the section, as they
    // would after a native jump.
    section.tabIndex = -1;
    section.focus({ preventScroll: true });

    if (lenis) lenis.scrollTo(section);
    else section.scrollIntoView();
  });
}
