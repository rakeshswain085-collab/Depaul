"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  buildThemeCssText,
  isSafeCustomUrl,
  type WebDesignCustomBlock,
  type WebDesignElementOverride,
  type WebDesignState,
} from "@/lib/web-design-schema";

type SelectedElementPayload = {
  key: string;
  tagName: string;
  label: string;
  isGlobal: boolean;
  isImage: boolean;
  imageUrl: string;
  siteImageSlot: string;
  settingKey: string;
  text: string;
  override: WebDesignElementOverride;
};

const EDITABLE_TEXT_TAGS = new Set([
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "P",
  "SPAN",
  "A",
  "BUTTON",
  "LI",
  "DT",
  "DD",
  "TD",
  "TH",
  "LABEL",
  "STRONG",
  "EM",
  "SMALL",
  "BLOCKQUOTE",
  "FIGCAPTION",
]);

function getDirectTextNode(el: HTMLElement): Text | null {
  for (const node of Array.from(el.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) {
      return node as Text;
    }
  }
  return null;
}

function getEditableText(el: HTMLElement): string {
  if (el.tagName === "IMG") return el.getAttribute("alt") ?? "";
  if (el.children.length === 0) return el.textContent ?? "";
  const direct = getDirectTextNode(el);
  if (direct) return direct.textContent ?? "";
  if (!el.querySelector("section, article, form, table, ul, ol, div")) {
    return el.textContent ?? "";
  }
  return "";
}

function setEditableText(el: HTMLElement, nextText: string) {
  if (el.tagName === "IMG") return;
  if (el.children.length === 0) {
    if (el.textContent !== nextText) {
      el.textContent = nextText;
    }
    return;
  }
  const direct = getDirectTextNode(el);
  if (direct) {
    if (direct.textContent !== nextText) {
      direct.textContent = nextText;
    }
    return;
  }
  if (!el.querySelector("section, article, form, table, ul, ol, div")) {
    if (el.textContent !== nextText) {
      el.textContent = nextText;
    }
  }
}

function buildElementLabel(el: HTMLElement): string {
  if (el.dataset.siteImageSlot) return `Image (${el.dataset.siteImageSlot})`;
  if (el.dataset.settingKey) return `${el.tagName} (${el.dataset.settingKey})`;
  const snippet = (el.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
  return snippet ? `${el.tagName}: "${snippet}"` : el.tagName;
}

function getWdElementKey(el: HTMLElement, pathname: string): string | null {
  if (el.closest("#wd-editor-hud")) return null;
  if (el.closest("[data-wd-custom-block]")) return null;

  const landmark =
    (el.closest("header") as HTMLElement | null) ||
    (el.closest("footer") as HTMLElement | null) ||
    (el.closest("main") as HTMLElement | null) ||
    (el.closest(".site-web-design-root") as HTMLElement | null);

  if (!landmark) return null;

  const isGlobal =
    landmark.tagName === "HEADER" || landmark.tagName === "FOOTER";
  const prefix = isGlobal ? "global" : pathname || "/";

  const parts: string[] = [];
  let cursor: HTMLElement | null = el;

  while (cursor && cursor !== landmark) {
    const tag = cursor.tagName.toLowerCase();
    const parent: HTMLElement | null = cursor.parentElement;
    if (!parent) break;
    const sameTagSiblings = Array.from(parent.children).filter(
      (child) =>
        !child.hasAttribute("data-wd-custom-block") &&
        child.tagName === cursor?.tagName,
    );
    const index = sameTagSiblings.indexOf(cursor);
    parts.unshift(`${tag}[${Math.max(0, index)}]`);
    cursor = parent;
  }

  parts.unshift(landmark.tagName.toLowerCase());
  return `${prefix}::${parts.join(">")}`;
}

function findElementByKey(
  key: string,
  pathname: string,
): HTMLElement | null {
  const sepIndex = key.indexOf("::");
  if (sepIndex === -1) return null;
  const scope = key.slice(0, sepIndex);
  if (scope !== "global" && scope !== pathname) return null;

  const selectorPath = key.slice(sepIndex + 2);
  const parts = selectorPath.split(">");
  const rootTag = parts.shift();
  if (!rootTag) return null;

  const root = document.querySelector(`.site-web-design-root ${rootTag}`);
  if (!(root instanceof HTMLElement)) return null;

  let current: HTMLElement = root;
  for (const part of parts) {
    const match = part.match(/^([a-z0-9-]+)\[(\d+)\]$/i);
    if (!match) return null;
    const [, tag, idxStr] = match;
    const idx = Number(idxStr);
    const matchingChildren = Array.from(current.children).filter(
      (c): c is HTMLElement =>
        c instanceof HTMLElement &&
        !c.hasAttribute("data-wd-custom-block") &&
        c.tagName.toLowerCase() === tag,
    );
    const next = matchingChildren[idx];
    if (!next) return null;
    current = next;
  }
  return current;
}

function createTextEl<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text: string,
  field?: string,
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (className) el.className = className;
  el.textContent = text;
  if (field) el.dataset.wdBlockField = field;
  return el;
}

function populateCustomBlockElement(
  wrapper: HTMLElement,
  block: WebDesignCustomBlock,
) {
  wrapper.replaceChildren();
  wrapper.setAttribute("data-wd-custom-block", block.id);
  wrapper.setAttribute("data-wd-block-type", block.type);

  const align = block.textAlign ?? "left";
  const alignClass =
    align === "center"
      ? "text-center"
      : align === "right"
        ? "text-right"
        : "text-left";
  const accent = block.accentColor || "#d9922b";

  if (block.type === "divider") {
    wrapper.className = "mx-auto max-w-7xl px-4 py-4 sm:py-6";
    const hr = document.createElement("hr");
    hr.className = "border-0 h-px w-full";
    hr.style.backgroundColor = block.accentColor || "#e2e8f0";
    wrapper.appendChild(hr);
    return;
  }

  if (block.type === "heading") {
    wrapper.className = `mx-auto max-w-7xl px-4 py-6 sm:py-8 ${alignClass}`;
    if (block.eyebrow) {
      const pill = createTextEl(
        "p",
        "inline-flex items-center rounded-full px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-[0.2em]",
        block.eyebrow,
        "eyebrow",
      );
      pill.style.backgroundColor = `${accent}22`;
      pill.style.color = block.textColor || "#0b3b3c";
      wrapper.appendChild(pill);
    }
    if (block.title) {
      const h2 = createTextEl(
        "h2",
        "mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl lg:text-4xl",
        block.title,
        "title",
      );
      h2.style.color = block.textColor || "#0b3b3c";
      wrapper.appendChild(h2);
    }
    const bar = document.createElement("div");
    bar.className = `mt-3 h-1 w-16 rounded-full ${
      align === "center" ? "mx-auto" : align === "right" ? "ml-auto" : ""
    }`;
    bar.style.backgroundColor = accent;
    wrapper.appendChild(bar);
    return;
  }

  if (block.type === "paragraph") {
    wrapper.className = "mx-auto max-w-7xl px-4 py-4 sm:py-6";
    const box = document.createElement("div");
    box.className = `rounded-2xl border border-slate-200/80 p-5 shadow-xs sm:p-6 ${alignClass}`;
    if (block.backgroundColor) box.style.backgroundColor = block.backgroundColor;
    const p = createTextEl(
      "p",
      "whitespace-pre-line text-sm leading-7 sm:text-base",
      block.body || "",
      "body",
    );
    p.style.color = block.textColor || "#334155";
    box.appendChild(p);
    wrapper.appendChild(box);
    return;
  }

  if (block.type === "button") {
    wrapper.className = `mx-auto max-w-7xl px-4 py-4 sm:py-6 ${alignClass}`;
    const safeHref = isSafeCustomUrl(block.buttonUrl) ? block.buttonUrl : "#";
    const link = document.createElement("a");
    link.href = safeHref;
    if (safeHref.startsWith("http")) {
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    }
    link.className =
      "inline-flex items-center gap-2 rounded-xl px-6 py-3 text-xs font-extrabold uppercase tracking-wider shadow-md transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg sm:text-sm";
    link.style.backgroundColor = block.backgroundColor || "#d9922b";
    link.style.color = block.textColor || "#062426";
    link.dataset.wdBlockField = "buttonText";
    link.textContent = block.buttonText || "Learn More";
    wrapper.appendChild(link);
    return;
  }

  if (block.type === "image") {
    wrapper.className = "mx-auto max-w-7xl px-4 py-6 sm:py-8";
    const figure = document.createElement("figure");
    figure.className = `overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-md ${alignClass}`;
    if (block.backgroundColor) figure.style.backgroundColor = block.backgroundColor;
    const img = document.createElement("img");
    img.src =
      block.imageUrl && /^(?:\/(?!\/)|https?:\/\/)/i.test(block.imageUrl)
        ? block.imageUrl
        : "/images/campus-hero.png";
    img.alt = block.title || "School photograph";
    img.loading = "lazy";
    img.className = "max-h-[460px] w-full object-cover";
    figure.appendChild(img);

    if (block.title || block.body) {
      const cap = document.createElement("figcaption");
      cap.className = "p-4 sm:p-5";
      if (block.title) {
        const h3 = createTextEl(
          "h3",
          "text-base font-bold sm:text-lg",
          block.title,
          "title",
        );
        h3.style.color = block.textColor || "#0b3b3c";
        cap.appendChild(h3);
      }
      if (block.body) {
        const p = createTextEl(
          "p",
          "mt-1 text-xs leading-relaxed sm:text-sm",
          block.body,
          "body",
        );
        p.style.color = block.textColor || "#475569";
        cap.appendChild(p);
      }
      figure.appendChild(cap);
    }
    wrapper.appendChild(figure);
    return;
  }

  if (block.type === "card") {
    wrapper.className = "mx-auto max-w-7xl px-4 py-5 sm:py-6";
    const card = document.createElement("article");
    card.className = `rounded-2xl border border-slate-200 p-6 shadow-sm transition-all duration-300 hover:shadow-md ${alignClass}`;
    card.style.backgroundColor = block.backgroundColor || "#ffffff";
    card.style.borderTopWidth = "4px";
    card.style.borderTopColor = accent;

    const topRow = document.createElement("div");
    topRow.className = `flex flex-wrap items-center gap-2.5 ${
      align === "center"
        ? "justify-center"
        : align === "right"
          ? "justify-end"
          : "justify-start"
    }`;
    if (block.icon) {
      const iconSpan = createTextEl(
        "span",
        "flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-xl",
        block.icon,
      );
      topRow.appendChild(iconSpan);
    }
    if (block.badge) {
      const badgeSpan = createTextEl(
        "span",
        "rounded-full px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider",
        block.badge,
        "badge",
      );
      badgeSpan.style.backgroundColor = `${accent}26`;
      badgeSpan.style.color = block.textColor || "#0b3b3c";
      topRow.appendChild(badgeSpan);
    }
    if (topRow.childElementCount > 0) card.appendChild(topRow);

    if (block.title) {
      const h3 = createTextEl(
        "h3",
        "mt-3.5 text-lg font-extrabold sm:text-xl",
        block.title,
        "title",
      );
      h3.style.color = block.textColor || "#0b3b3c";
      card.appendChild(h3);
    }
    if (block.body) {
      const p = createTextEl(
        "p",
        "mt-2 whitespace-pre-line text-sm leading-relaxed",
        block.body,
        "body",
      );
      p.style.color = block.textColor || "#475569";
      card.appendChild(p);
    }
    if (block.buttonText) {
      const safeHref = isSafeCustomUrl(block.buttonUrl) ? block.buttonUrl : "#";
      const btn = document.createElement("a");
      btn.href = safeHref;
      if (safeHref.startsWith("http")) {
        btn.target = "_blank";
        btn.rel = "noopener noreferrer";
      }
      btn.className =
        "mt-4 inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold uppercase tracking-wider shadow-xs transition hover:opacity-90";
      btn.style.backgroundColor = accent;
      btn.style.color = "#062426";
      btn.dataset.wdBlockField = "buttonText";
      btn.textContent = block.buttonText;
      card.appendChild(btn);
    }
    wrapper.appendChild(card);
    return;
  }

  if (block.type === "banner") {
    wrapper.className = "mx-auto max-w-7xl px-4 py-5 sm:py-6";
    const banner = document.createElement("div");
    banner.className =
      "flex flex-col gap-4 rounded-3xl p-6 shadow-lg sm:flex-row sm:items-center sm:justify-between sm:p-8";
    banner.style.backgroundColor = block.backgroundColor || "#0b3b3c";
    banner.style.color = block.textColor || "#ffffff";

    const content = document.createElement("div");
    content.className = `min-w-0 flex-1 ${alignClass}`;
    if (block.badge) {
      const badgeEl = createTextEl(
        "span",
        "inline-flex items-center rounded-full px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.18em]",
        block.badge,
        "badge",
      );
      badgeEl.style.backgroundColor = accent;
      badgeEl.style.color = "#062426";
      content.appendChild(badgeEl);
    }
    if (block.title) {
      const h3 = createTextEl(
        "h3",
        "mt-2.5 text-xl font-extrabold tracking-tight sm:text-2xl",
        block.title,
        "title",
      );
      h3.style.color = block.textColor || "#ffffff";
      content.appendChild(h3);
    }
    if (block.body) {
      const p = createTextEl(
        "p",
        "mt-1.5 whitespace-pre-line text-sm leading-relaxed opacity-90",
        block.body,
        "body",
      );
      p.style.color = block.textColor || "#e2e8f0";
      content.appendChild(p);
    }
    banner.appendChild(content);

    if (block.buttonText) {
      const safeHref = isSafeCustomUrl(block.buttonUrl) ? block.buttonUrl : "#";
      const btn = document.createElement("a");
      btn.href = safeHref;
      if (safeHref.startsWith("http")) {
        btn.target = "_blank";
        btn.rel = "noopener noreferrer";
      }
      btn.className =
        "inline-flex shrink-0 items-center justify-center rounded-xl px-5 py-3 text-xs font-extrabold uppercase tracking-wider shadow-md transition hover:opacity-90 sm:text-sm";
      btn.style.backgroundColor = accent;
      btn.style.color = "#062426";
      btn.dataset.wdBlockField = "buttonText";
      btn.textContent = block.buttonText;
      banner.appendChild(btn);
    }

    wrapper.appendChild(banner);
    return;
  }

  // "section"
  wrapper.className = "px-4 py-10 sm:py-14";
  if (block.backgroundColor) wrapper.style.backgroundColor = block.backgroundColor;
  const container = document.createElement("div");
  container.className = block.imageUrl
    ? "mx-auto grid max-w-7xl items-center gap-8 lg:grid-cols-2"
    : `mx-auto max-w-7xl ${alignClass}`;

  const textCol = document.createElement("div");
  textCol.className = `min-w-0 ${alignClass}`;
  if (block.eyebrow) {
    const eyebrow = createTextEl(
      "p",
      "inline-flex items-center rounded-full px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-[0.2em]",
      block.eyebrow,
      "eyebrow",
    );
    eyebrow.style.backgroundColor = `${accent}24`;
    eyebrow.style.color = block.textColor || "#0b3b3c";
    textCol.appendChild(eyebrow);
  }
  if (block.title) {
    const h2 = createTextEl(
      "h2",
      "mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl lg:text-4xl",
      block.title,
      "title",
    );
    h2.style.color = block.textColor || "#0b3b3c";
    textCol.appendChild(h2);
  }
  const bar = document.createElement("div");
  bar.className = `mt-3.5 h-1 w-16 rounded-full ${
    !block.imageUrl && align === "center"
      ? "mx-auto"
      : !block.imageUrl && align === "right"
        ? "ml-auto"
        : ""
  }`;
  bar.style.backgroundColor = accent;
  textCol.appendChild(bar);

  if (block.body) {
    const p = createTextEl(
      "p",
      "mt-4 whitespace-pre-line text-sm leading-relaxed sm:text-base sm:leading-7",
      block.body,
      "body",
    );
    p.style.color = block.textColor || "#475569";
    textCol.appendChild(p);
  }
  if (block.buttonText) {
    const safeHref = isSafeCustomUrl(block.buttonUrl) ? block.buttonUrl : "#";
    const btn = document.createElement("a");
    btn.href = safeHref;
    if (safeHref.startsWith("http")) {
      btn.target = "_blank";
      btn.rel = "noopener noreferrer";
    }
    btn.className =
      "mt-6 inline-flex items-center gap-2 rounded-xl px-6 py-3 text-xs font-extrabold uppercase tracking-wider shadow-md transition hover:opacity-90 sm:text-sm";
    btn.style.backgroundColor = accent;
    btn.style.color = "#062426";
    btn.dataset.wdBlockField = "buttonText";
    btn.textContent = block.buttonText;
    textCol.appendChild(btn);
  }
  container.appendChild(textCol);

  if (block.imageUrl && /^(?:\/(?!\/)|https?:\/\/)/i.test(block.imageUrl)) {
    const imgWrap = document.createElement("div");
    imgWrap.className =
      "overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-lg";
    const img = document.createElement("img");
    img.src = block.imageUrl;
    img.alt = block.title || "Custom section image";
    img.loading = "lazy";
    img.className = "max-h-[380px] w-full object-cover";
    imgWrap.appendChild(img);
    container.appendChild(imgWrap);
  }

  wrapper.appendChild(container);
}

type OriginalSnapshot = {
  text: string | null;
  src: string | null;
  color: string;
  backgroundColor: string;
  fontSize: string;
  fontWeight: string;
  textAlign: string;
  display: string;
};

export function WebDesignRuntime({
  initialDesign,
}: {
  initialDesign: WebDesignState;
}) {
  const pathname = usePathname() || "/";
  const router = useRouter();
  const [previewDesign, setPreviewDesign] = useState<WebDesignState | null>(
    null,
  );
  const design = previewDesign ?? initialDesign;

  const [editMode, setEditMode] = useState<"off" | "edit" | "navigate">("off");

  const originalsRef = useRef(new WeakMap<HTMLElement, OriginalSnapshot>());
  const touchedRef = useRef(new Set<HTMLElement>());
  const inlineEditingElRef = useRef<HTMLElement | null>(null);
  const selectedKeyRef = useRef<string | null>(null);
  const selectedBlockIdRef = useRef<string | null>(null);
  const isMutatingCustomDomRef = useRef(false);

  const hoverBoxRef = useRef<HTMLDivElement | null>(null);
  const hoverLabelRef = useRef<HTMLSpanElement | null>(null);
  const selectedBoxRef = useRef<HTMLDivElement | null>(null);
  const selectedLabelRef = useRef<HTMLSpanElement | null>(null);

  const designRef = useRef(design);
  const editModeRef = useRef(editMode);
  const pathnameRef = useRef(pathname);

  useEffect(() => {
    designRef.current = design;
    editModeRef.current = editMode;
    pathnameRef.current = pathname;
  });

  // Keep dynamic <style id="manual-web-design-theme"> synced
  useEffect(() => {
    const css = buildThemeCssText(design.theme);
    let styleEl = document.getElementById(
      "manual-web-design-theme",
    ) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = "manual-web-design-theme";
      document.head.appendChild(styleEl);
    }
    if (styleEl.textContent !== css) {
      styleEl.textContent = css;
    }
  }, [design.theme]);

  const positionSelectedBox = useCallback(() => {
    const box = selectedBoxRef.current;
    const labelEl = selectedLabelRef.current;
    if (!box || !labelEl) return;

    if (editModeRef.current !== "edit") {
      box.style.display = "none";
      return;
    }

    let el: HTMLElement | null = null;
    if (selectedBlockIdRef.current) {
      el = document.querySelector(
        `[data-wd-custom-block="${selectedBlockIdRef.current}"]`,
      );
    } else if (selectedKeyRef.current) {
      el = findElementByKey(selectedKeyRef.current, pathnameRef.current);
    }

    if (!el) {
      box.style.display = "none";
      return;
    }

    const rect = el.getBoundingClientRect();
    box.style.display = "block";
    box.style.top = `${rect.top}px`;
    box.style.left = `${rect.left}px`;
    box.style.width = `${rect.width}px`;
    box.style.height = `${rect.height}px`;
    labelEl.textContent = selectedBlockIdRef.current
      ? `Added Block · ${el.dataset.wdBlockType ?? "custom"}`
      : el.dataset.siteImageSlot
        ? `Selected: ${el.tagName} · ${el.dataset.siteImageSlot}`
        : el.dataset.settingKey
          ? `Selected: ${el.tagName} · ${el.dataset.settingKey}`
          : `Selected: ${el.tagName}`;
  }, []);

  const syncCustomBlocks = useCallback(() => {
    const root = document.querySelector(".site-web-design-root");
    const mainEl = document.querySelector(".site-web-design-root main");
    if (!(root instanceof HTMLElement) || !(mainEl instanceof HTMLElement)) {
      return;
    }

    const activeBlocks = (designRef.current.customBlocks ?? []).filter(
      (b) => b.pagePath === pathname || b.pagePath === "global",
    );

    const expectedKey = JSON.stringify(activeBlocks);
    const currentRenderedKey = mainEl.dataset.wdBlocksRenderedKey ?? "";
    const existingNodes = Array.from(
      root.querySelectorAll<HTMLElement>("[data-wd-custom-block]"),
    );

    if (
      expectedKey === currentRenderedKey &&
      existingNodes.length === activeBlocks.length &&
      !inlineEditingElRef.current
    ) {
      return;
    }

    isMutatingCustomDomRef.current = true;
    try {
      const activeIds = new Set(activeBlocks.map((b) => b.id));
      for (const node of existingNodes) {
        const id = node.getAttribute("data-wd-custom-block");
        if (!id || !activeIds.has(id)) {
          node.remove();
        }
      }

      const existingMap = new Map<string, HTMLElement>();
      for (const node of root.querySelectorAll<HTMLElement>(
        "[data-wd-custom-block]",
      )) {
        const id = node.getAttribute("data-wd-custom-block");
        if (id) existingMap.set(id, node);
      }

      // Track first native child of main so "top" blocks stay in order before native content
      const firstNativeMainChild =
        Array.from(mainEl.children).find(
          (c) => !c.hasAttribute("data-wd-custom-block"),
        ) ?? null;

      for (const block of activeBlocks) {
        let el = existingMap.get(block.id);
        const blockSig = JSON.stringify(block);
        if (!el) {
          el = document.createElement("div");
          el.dataset.wdSig = blockSig;
          populateCustomBlockElement(el, block);
        } else if (
          el.dataset.wdSig !== blockSig &&
          !el.contains(inlineEditingElRef.current)
        ) {
          el.dataset.wdSig = blockSig;
          populateCustomBlockElement(el, block);
        }

        if (
          (block.position === "before" || block.position === "after") &&
          block.anchorKey
        ) {
          const anchor = findElementByKey(block.anchorKey, pathname);
          if (anchor && anchor.parentElement) {
            if (block.position === "before") {
              if (anchor.previousElementSibling !== el) {
                anchor.parentElement.insertBefore(el, anchor);
              }
            } else if (anchor.nextElementSibling !== el) {
              anchor.parentElement.insertBefore(el, anchor.nextElementSibling);
            }
            continue;
          }
        }

        if (block.position === "top") {
          mainEl.insertBefore(el, firstNativeMainChild);
        } else {
          mainEl.appendChild(el);
        }
      }

      mainEl.dataset.wdBlocksRenderedKey = expectedKey;
    } finally {
      queueMicrotask(() => {
        isMutatingCustomDomRef.current = false;
      });
    }
  }, [pathname]);

  // Apply overrides for current pathname + global header/footer
  const applyOverrides = useCallback(() => {
    const currentDesign = designRef.current;
    const activeElements = new Set<HTMLElement>();

    for (const [key, override] of Object.entries(currentDesign.elements)) {
      const el = findElementByKey(key, pathname);
      if (!el) continue;
      if (inlineEditingElRef.current === el) {
        activeElements.add(el);
        continue;
      }

      if (!originalsRef.current.has(el)) {
        originalsRef.current.set(el, {
          text: el.tagName === "IMG" ? null : getEditableText(el) || null,
          src: el.tagName === "IMG" ? el.getAttribute("src") : null,
          color: el.style.color,
          backgroundColor: el.style.backgroundColor,
          fontSize: el.style.fontSize,
          fontWeight: el.style.fontWeight,
          textAlign: el.style.textAlign,
          display: el.style.display,
        });
      }

      const original = originalsRef.current.get(el)!;
      touchedRef.current.add(el);
      activeElements.add(el);

      if (
        typeof override.text === "string" &&
        !el.dataset.settingKey &&
        el.tagName !== "IMG"
      ) {
        setEditableText(el, override.text);
      } else if (
        typeof override.text !== "string" &&
        original.text !== null &&
        !el.dataset.settingKey
      ) {
        setEditableText(el, original.text);
      }

      if (
        el.tagName === "IMG" &&
        override.imageUrl &&
        el.getAttribute("src") !== override.imageUrl
      ) {
        el.setAttribute("src", override.imageUrl);
      } else if (
        el.tagName === "IMG" &&
        !override.imageUrl &&
        original.src &&
        !el.dataset.siteImageSlot &&
        el.getAttribute("src") !== original.src
      ) {
        el.setAttribute("src", original.src);
      }

      el.style.color = override.color ?? original.color;
      el.style.backgroundColor =
        override.backgroundColor ?? original.backgroundColor;
      el.style.fontSize = override.fontSize ?? original.fontSize;
      el.style.fontWeight = override.fontWeight ?? original.fontWeight;
      el.style.textAlign = override.textAlign ?? original.textAlign;
      el.style.display =
        override.hidden || override.deleted ? "none" : original.display;
    }

    for (const el of Array.from(touchedRef.current)) {
      if (activeElements.has(el)) continue;
      const original = originalsRef.current.get(el);
      if (original) {
        if (
          original.text !== null &&
          !el.dataset.settingKey &&
          el.tagName !== "IMG"
        ) {
          setEditableText(el, original.text);
        }
        if (el.tagName === "IMG" && original.src && !el.dataset.siteImageSlot) {
          el.setAttribute("src", original.src);
        }
        el.style.color = original.color;
        el.style.backgroundColor = original.backgroundColor;
        el.style.fontSize = original.fontSize;
        el.style.fontWeight = original.fontWeight;
        el.style.textAlign = original.textAlign;
        el.style.display = original.display;
      }
      touchedRef.current.delete(el);
    }

    syncCustomBlocks();
    positionSelectedBox();
  }, [pathname, positionSelectedBox, syncCustomBlocks]);

  useEffect(() => {
    applyOverrides();
    const root = document.querySelector(".site-web-design-root");
    if (!root) return;

    let rafId = 0;
    const observer = new MutationObserver(() => {
      if (isMutatingCustomDomRef.current) return;
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => applyOverrides());
    });
    observer.observe(root, { childList: true, subtree: true });

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [design, pathname, applyOverrides]);

  // Detect Manual Web Design Edit Mode (only when embedded in same-origin Admin Studio)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const hasParam = params.get("__web_design_edit") === "1";
    const inIframe = window.parent !== window;
    if (!inIframe) return;

    if (hasParam) {
      sessionStorage.setItem("wd_edit_session", "1");
    }
    const active = hasParam || sessionStorage.getItem("wd_edit_session") === "1";
    if (!active) return;

    const rafId = requestAnimationFrame(() => {
      setEditMode((prev) => (prev === "off" ? "edit" : prev));
      window.parent.postMessage(
        { type: "WD_IFRAME_READY", pathname },
        window.location.origin,
      );
    });
    return () => cancelAnimationFrame(rafId);
  }, [pathname]);

  useEffect(() => {
    if (editMode !== "edit") return;
    window.addEventListener("scroll", positionSelectedBox, true);
    window.addEventListener("resize", positionSelectedBox);
    return () => {
      window.removeEventListener("scroll", positionSelectedBox, true);
      window.removeEventListener("resize", positionSelectedBox);
    };
  }, [editMode, positionSelectedBox]);

  // Parent <-> Iframe message bridge
  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      const data = event.data as
        | { type?: string; payload?: unknown }
        | undefined;
      if (!data?.type) return;

      if (data.type === "WD_PREVIEW_DESIGN" && data.payload) {
        setPreviewDesign(data.payload as WebDesignState);
      } else if (data.type === "WD_PREVIEW_SETTINGS" && data.payload) {
        const nextSettings = data.payload as Record<string, unknown>;
        window.dispatchEvent(
          new CustomEvent("wd-settings-update", { detail: nextSettings }),
        );
        document
          .querySelectorAll<HTMLElement>("main [data-setting-key]")
          .forEach((el) => {
            const key = el.dataset.settingKey;
            if (key && typeof nextSettings[key] === "string") {
              setEditableText(el, nextSettings[key] as string);
            }
          });
        requestAnimationFrame(positionSelectedBox);
      } else if (data.type === "WD_PREVIEW_SITE_IMAGE" && data.payload) {
        window.dispatchEvent(
          new CustomEvent("wd-site-image-update", { detail: data.payload }),
        );
      } else if (data.type === "WD_SET_MODE") {
        const nextMode = data.payload === "navigate" ? "navigate" : "edit";
        setEditMode(nextMode);
        if (nextMode === "navigate") {
          selectedKeyRef.current = null;
          selectedBlockIdRef.current = null;
          if (hoverBoxRef.current) hoverBoxRef.current.style.display = "none";
          if (selectedBoxRef.current)
            selectedBoxRef.current.style.display = "none";
        }
      } else if (data.type === "WD_NAVIGATE" && typeof data.payload === "string") {
        const target = data.payload.includes("?")
          ? `${data.payload}&__web_design_edit=1`
          : `${data.payload}?__web_design_edit=1`;
        selectedKeyRef.current = null;
        selectedBlockIdRef.current = null;
        if (hoverBoxRef.current) hoverBoxRef.current.style.display = "none";
        if (selectedBoxRef.current)
          selectedBoxRef.current.style.display = "none";
        router.push(target);
      } else if (data.type === "WD_SELECT_KEY") {
        selectedBlockIdRef.current = null;
        selectedKeyRef.current =
          typeof data.payload === "string" ? data.payload : null;
        positionSelectedBox();
      } else if (data.type === "WD_SELECT_BLOCK") {
        selectedKeyRef.current = null;
        selectedBlockIdRef.current =
          typeof data.payload === "string" ? data.payload : null;
        positionSelectedBox();
      }
    }

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [router, positionSelectedBox]);

  // Interactive hover, click-to-select, and double-click inline text editing inside iframe
  useEffect(() => {
    if (editMode === "off") return;

    function resolveEditableTarget(raw: EventTarget | null): HTMLElement | null {
      const el =
        raw instanceof HTMLElement
          ? raw
          : raw instanceof Element
            ? (raw.closest("*") as HTMLElement | null)
            : null;
      const candidate =
        el instanceof SVGElement
          ? (el.closest("a, button, div, span, section") as HTMLElement | null)
          : el;
      if (!(candidate instanceof HTMLElement)) return null;
      if (candidate.closest("#wd-editor-hud")) return null;
      if (!candidate.closest(".site-web-design-root")) return null;
      return candidate;
    }

    function sendSelection(el: HTMLElement) {
      const customContainer = el.closest(
        "[data-wd-custom-block]",
      ) as HTMLElement | null;
      if (customContainer) {
        const blockId = customContainer.getAttribute("data-wd-custom-block");
        if (!blockId) return;
        selectedKeyRef.current = null;
        selectedBlockIdRef.current = blockId;
        positionSelectedBox();
        window.parent.postMessage(
          { type: "WD_BLOCK_SELECTED", payload: { blockId } },
          window.location.origin,
        );
        return;
      }

      const key = getWdElementKey(el, pathnameRef.current);
      if (!key) return;
      selectedBlockIdRef.current = null;
      selectedKeyRef.current = key;
      positionSelectedBox();
      const override = designRef.current.elements[key] ?? {};
      const payload: SelectedElementPayload = {
        key,
        tagName: el.tagName,
        label: buildElementLabel(el),
        isGlobal: key.startsWith("global::"),
        isImage: el.tagName === "IMG",
        imageUrl: el.tagName === "IMG" ? el.getAttribute("src") ?? "" : "",
        siteImageSlot: el.dataset.siteImageSlot ?? "",
        settingKey: el.dataset.settingKey ?? "",
        text: getEditableText(el),
        override,
      };
      window.parent.postMessage(
        { type: "WD_ELEMENT_SELECTED", payload },
        window.location.origin,
      );
    }

    function handleMouseMove(e: MouseEvent) {
      const hoverBox = hoverBoxRef.current;
      const hoverLabel = hoverLabelRef.current;
      if (!hoverBox || !hoverLabel) return;
      if (editModeRef.current !== "edit") {
        hoverBox.style.display = "none";
        return;
      }
      const target = resolveEditableTarget(e.target);
      if (!target) {
        hoverBox.style.display = "none";
        return;
      }
      const customContainer = target.closest(
        "[data-wd-custom-block]",
      ) as HTMLElement | null;
      const highlightEl = customContainer ?? target;
      const rect = highlightEl.getBoundingClientRect();
      hoverBox.style.display = "block";
      hoverBox.style.top = `${rect.top}px`;
      hoverBox.style.left = `${rect.left}px`;
      hoverBox.style.width = `${rect.width}px`;
      hoverBox.style.height = `${rect.height}px`;
      hoverLabel.textContent = customContainer
        ? `Added: ${customContainer.dataset.wdBlockType ?? "block"}`
        : target.dataset.siteImageSlot
          ? `IMG · ${target.dataset.siteImageSlot}`
          : target.dataset.settingKey
            ? `${target.tagName} · ${target.dataset.settingKey}`
            : target.tagName;
    }

    function handleClick(e: MouseEvent) {
      const target = resolveEditableTarget(e.target);
      if (!target) return;

      if (editModeRef.current === "navigate") {
        const anchor = target.closest("a");
        if (anchor instanceof HTMLAnchorElement) {
          const href = anchor.getAttribute("href");
          if (href && href.startsWith("/") && !href.startsWith("//")) {
            e.preventDefault();
            const targetUrl = href.includes("?")
              ? `${href}&__web_design_edit=1`
              : `${href}?__web_design_edit=1`;
            router.push(targetUrl);
          }
        }
        return;
      }

      if (inlineEditingElRef.current === target) {
        return;
      }

      e.preventDefault();
      e.stopPropagation();
      sendSelection(target);
    }

    function finishInlineEdit(el: HTMLElement) {
      el.removeAttribute("contenteditable");
      el.style.outline = "";
      if (inlineEditingElRef.current === el) {
        inlineEditingElRef.current = null;
      }
    }

    function handleDblClick(e: MouseEvent) {
      if (editModeRef.current !== "edit") return;
      const target = resolveEditableTarget(e.target);
      if (!target) return;
      if (!EDITABLE_TEXT_TAGS.has(target.tagName)) return;
      if (target.children.length > 0 && !getDirectTextNode(target)) return;

      e.preventDefault();
      e.stopPropagation();

      if (inlineEditingElRef.current && inlineEditingElRef.current !== target) {
        finishInlineEdit(inlineEditingElRef.current);
      }

      inlineEditingElRef.current = target;
      target.setAttribute("contenteditable", "true");
      target.focus();

      const customContainer = target.closest(
        "[data-wd-custom-block]",
      ) as HTMLElement | null;
      const customBlockId =
        customContainer?.getAttribute("data-wd-custom-block") ?? "";
      const blockField = target.dataset.wdBlockField ?? "";
      const key = customContainer
        ? null
        : getWdElementKey(target, pathnameRef.current);
      const settingKey = target.dataset.settingKey ?? "";

      const onInput = () => {
        if (customBlockId && blockField) {
          window.parent.postMessage(
            {
              type: "WD_BLOCK_INLINE_TEXT_CHANGE",
              payload: {
                blockId: customBlockId,
                field: blockField,
                text: getEditableText(target),
              },
            },
            window.location.origin,
          );
          positionSelectedBox();
          return;
        }
        if (!key) return;
        window.parent.postMessage(
          {
            type: "WD_INLINE_TEXT_CHANGE",
            payload: {
              key,
              settingKey,
              text: getEditableText(target),
            },
          },
          window.location.origin,
        );
        positionSelectedBox();
      };

      const onKeyDown = (ke: KeyboardEvent) => {
        if (
          ke.key === "Escape" ||
          (ke.key === "Enter" && target.tagName !== "P")
        ) {
          ke.preventDefault();
          target.blur();
        }
      };

      const onBlur = () => {
        target.removeEventListener("input", onInput);
        target.removeEventListener("keydown", onKeyDown);
        target.removeEventListener("blur", onBlur);
        finishInlineEdit(target);
      };

      target.addEventListener("input", onInput);
      target.addEventListener("keydown", onKeyDown);
      target.addEventListener("blur", onBlur);
    }

    document.addEventListener("mousemove", handleMouseMove, true);
    document.addEventListener("click", handleClick, true);
    document.addEventListener("dblclick", handleDblClick, true);

    return () => {
      document.removeEventListener("mousemove", handleMouseMove, true);
      document.removeEventListener("click", handleClick, true);
      document.removeEventListener("dblclick", handleDblClick, true);
    };
  }, [editMode, router, positionSelectedBox]);

  function triggerQuickAction(action: "add-after" | "delete") {
    window.parent.postMessage(
      {
        type: "WD_QUICK_ACTION",
        payload: {
          action,
          key: selectedKeyRef.current,
          blockId: selectedBlockIdRef.current,
        },
      },
      window.location.origin,
    );
  }

  if (editMode !== "edit") return null;

  return (
    <div id="wd-editor-hud" className="pointer-events-none fixed inset-0 z-[9999]">
      <div
        ref={hoverBoxRef}
        style={{ display: "none" }}
        className="fixed border border-dashed border-sky-500 bg-sky-500/5 transition-all duration-75"
      >
        <span
          ref={hoverLabelRef}
          className="absolute -top-5 left-0 rounded bg-sky-600 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white shadow"
        />
      </div>

      <div
        ref={selectedBoxRef}
        style={{ display: "none" }}
        className="fixed border-2 border-amber-500 bg-amber-400/10"
      >
        <div className="pointer-events-auto absolute -top-7 left-0 flex items-center gap-1 whitespace-nowrap">
          <span
            ref={selectedLabelRef}
            className="rounded bg-amber-500 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-950 shadow"
          />
          <button
            type="button"
            onClick={() => triggerQuickAction("add-after")}
            className="rounded bg-emerald-600 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white shadow hover:bg-emerald-500"
          >
            + Add Below
          </button>
          <button
            type="button"
            onClick={() => triggerQuickAction("delete")}
            className="rounded bg-red-600 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white shadow hover:bg-red-500"
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  );
}
