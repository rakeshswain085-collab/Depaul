"use client";

/**
 * Cross-browser DOM & Web API helpers so all features work reliably across
 * Chrome, Safari (macOS/iOS), Firefox, Edge, Samsung Internet, Opera, and WebViews.
 */

export function safeScrollToTop(smooth = false): void {
  if (typeof window === "undefined") return;
  try {
    if (smooth && "scrollBehavior" in document.documentElement.style) {
      window.scrollTo({ top: 0, left: 0, behavior: "smooth" });
      return;
    }
  } catch {
    // Fall back for older browsers that reject ScrollToOptions
  }
  try {
    window.scrollTo(0, 0);
  } catch {
    // Ignore scroll errors in restricted containers
  }
}

export function safeScrollIntoView(
  element: Element | null | undefined,
  smooth = true,
): void {
  if (!element) return;
  try {
    if (smooth && "scrollBehavior" in document.documentElement.style) {
      element.scrollIntoView({ behavior: "smooth", block: "nearest" });
      return;
    }
  } catch {
    // Fall back for Safari/WebViews rejecting ScrollIntoViewOptions
  }
  try {
    element.scrollIntoView(true);
  } catch {
    // Ignore
  }
}

export async function copyTextCrossBrowser(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback (required on HTTP/Safari/WebViews)
    }
  }

  if (typeof document === "undefined") return false;

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.top = "-9999px";
  textarea.style.left = "-9999px";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);

  try {
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    document.body.removeChild(textarea);
  }
}
