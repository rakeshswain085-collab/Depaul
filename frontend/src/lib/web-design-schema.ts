export type WebDesignFontKey =
  | "system"
  | "inter"
  | "serif"
  | "poppins"
  | "classic";

export type WebDesignRadiusStyle = "default" | "sharp" | "rounded" | "pill";

export type WebDesignTheme = {
  primaryColor: string;
  accentColor: string;
  backgroundColor: string;
  textColor: string;
  fontFamily: WebDesignFontKey;
  radiusStyle: WebDesignRadiusStyle;
  customCss: string;
};

export type WebDesignElementOverride = {
  text?: string;
  color?: string;
  backgroundColor?: string;
  fontSize?: string;
  fontWeight?: string;
  textAlign?: "left" | "center" | "right" | "";
  imageUrl?: string;
  hidden?: boolean;
  deleted?: boolean;
  label?: string;
};

export type WebDesignCustomBlockType =
  | "heading"
  | "paragraph"
  | "button"
  | "image"
  | "card"
  | "banner"
  | "section"
  | "divider";

export type WebDesignBlockPosition = "top" | "bottom" | "before" | "after";

export type WebDesignCustomBlock = {
  id: string;
  type: WebDesignCustomBlockType;
  pagePath: string;
  position: WebDesignBlockPosition;
  anchorKey?: string;
  eyebrow?: string;
  title?: string;
  body?: string;
  buttonText?: string;
  buttonUrl?: string;
  imageUrl?: string;
  badge?: string;
  icon?: string;
  textColor?: string;
  backgroundColor?: string;
  accentColor?: string;
  textAlign?: "left" | "center" | "right";
};

export type WebDesignState = {
  theme: WebDesignTheme;
  elements: Record<string, WebDesignElementOverride>;
  customBlocks: WebDesignCustomBlock[];
};

export const DEFAULT_WEB_DESIGN_THEME: WebDesignTheme = {
  primaryColor: "#0b3b3c",
  accentColor: "#d9922b",
  backgroundColor: "#f9fbfa",
  textColor: "#0f1f1e",
  fontFamily: "system",
  radiusStyle: "default",
  customCss: "",
};

export const DEFAULT_WEB_DESIGN_STATE: WebDesignState = {
  theme: DEFAULT_WEB_DESIGN_THEME,
  elements: {},
  customBlocks: [],
};

export const WEB_DESIGN_PAGES = [
  { path: "/", label: "Home Page" },
  { path: "/about", label: "About Us" },
  { path: "/academics", label: "Academics" },
  { path: "/facilities", label: "Facilities" },
  { path: "/facilities/photos", label: "Campus Photos" },
  { path: "/achievements", label: "Achievements" },
  { path: "/events", label: "Events" },
  { path: "/gallery", label: "Gallery" },
  { path: "/notices", label: "Notices" },
  { path: "/admission", label: "Admission" },
  { path: "/contact", label: "Contact Us" },
  { path: "/affiliation", label: "Affiliation" },
  { path: "/mandatory-disclosure", label: "Mandatory Disclosure" },
  { path: "/book-list", label: "Book List" },
  { path: "/download", label: "Download App" },
] as const;

export const WEB_DESIGN_BLOCK_TEMPLATES: Array<{
  type: WebDesignCustomBlockType;
  label: string;
  icon: string;
  description: string;
  defaults: Omit<WebDesignCustomBlock, "id" | "pagePath" | "position">;
}> = [
  {
    type: "banner",
    label: "Announcement Banner",
    icon: "📢",
    description: "Highlighted notice bar with badge and action button",
    defaults: {
      type: "banner",
      badge: "Announcement",
      title: "Admissions & Campus Update",
      body: "Important update for parents and students. Click below for details.",
      buttonText: "Learn More",
      buttonUrl: "/admission",
      backgroundColor: "#0b3b3c",
      textColor: "#ffffff",
      accentColor: "#d9922b",
      textAlign: "left",
    },
  },
  {
    type: "section",
    label: "Feature Section",
    icon: "🧩",
    description: "Full section with eyebrow, title, description, image & CTA",
    defaults: {
      type: "section",
      eyebrow: "Campus Highlight",
      title: "New Custom School Section",
      body: "Add announcements, academic highlights, or special school initiatives with optional image and button.",
      buttonText: "Explore Details",
      buttonUrl: "/about",
      backgroundColor: "#f8fafc",
      textColor: "#0f172a",
      accentColor: "#d9922b",
      textAlign: "left",
    },
  },
  {
    type: "card",
    label: "Info Card",
    icon: "🗂️",
    description: "Clean card with icon, heading, text & optional link",
    defaults: {
      type: "card",
      icon: "🎓",
      badge: "Featured",
      title: "Information Card Title",
      body: "Share key details, highlights, timings, or instructions in a framed card.",
      buttonText: "View More",
      buttonUrl: "/contact",
      backgroundColor: "#ffffff",
      textColor: "#0f172a",
      accentColor: "#d9922b",
      textAlign: "left",
    },
  },
  {
    type: "heading",
    label: "Heading / Title",
    icon: "🔤",
    description: "Bold section heading with optional eyebrow subtitle",
    defaults: {
      type: "heading",
      eyebrow: "School Spotlight",
      title: "Custom Section Heading",
      textColor: "#0b3b3c",
      accentColor: "#d9922b",
      textAlign: "center",
    },
  },
  {
    type: "paragraph",
    label: "Text Block",
    icon: "📝",
    description: "Clean paragraph block for messages or notes",
    defaults: {
      type: "paragraph",
      body: "Write your custom paragraph, message, or circular information here.",
      backgroundColor: "#ffffff",
      textColor: "#334155",
      textAlign: "left",
    },
  },
  {
    type: "button",
    label: "Button / Link",
    icon: "🔘",
    description: "Call-to-action button linking to any page or URL",
    defaults: {
      type: "button",
      buttonText: "Apply for Admission",
      buttonUrl: "/admission",
      backgroundColor: "#d9922b",
      textColor: "#062426",
      textAlign: "center",
    },
  },
  {
    type: "image",
    label: "Image / Photo",
    icon: "🖼️",
    description: "Upload or link a photo with optional caption",
    defaults: {
      type: "image",
      imageUrl: "/images/campus-hero.png",
      title: "Campus Photograph",
      body: "Add a caption or description for this photograph.",
      textAlign: "center",
    },
  },
  {
    type: "divider",
    label: "Divider / Spacer",
    icon: "➖",
    description: "Clean horizontal divider line between sections",
    defaults: {
      type: "divider",
      accentColor: "#e2e8f0",
    },
  },
];

export const WEB_DESIGN_FONTS: Record<
  WebDesignFontKey,
  { label: string; stack: string }
> = {
  system: {
    label: "Default Clean Sans",
    stack:
      '"Segoe UI", "Inter", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif',
  },
  inter: {
    label: "Modern UI Sans",
    stack:
      '"Inter", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  },
  poppins: {
    label: "Geometric Rounded",
    stack:
      '"Trebuchet MS", "Segoe UI", system-ui, -apple-system, sans-serif',
  },
  serif: {
    label: "Academic Serif",
    stack: 'Georgia, "Times New Roman", Times, serif',
  },
  classic: {
    label: "Editorial Classic",
    stack: '"Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif',
  },
};

export const WEB_DESIGN_PRESETS: Array<{
  name: string;
  primaryColor: string;
  accentColor: string;
  backgroundColor: string;
  textColor: string;
}> = [
  {
    name: "Oxford Emerald & Champagne (Default)",
    primaryColor: "#0b3b3c",
    accentColor: "#d9922b",
    backgroundColor: "#f9fbfa",
    textColor: "#0f1f1e",
  },
  {
    name: "Classic Navy & Gold",
    primaryColor: "#0e244b",
    accentColor: "#f2b31f",
    backgroundColor: "#ffffff",
    textColor: "#0f172a",
  },
  {
    name: "Midnight Indigo & Copper",
    primaryColor: "#1e1b4b",
    accentColor: "#d97706",
    backgroundColor: "#f8fafc",
    textColor: "#0f172a",
  },
  {
    name: "Academic Crimson & Gold",
    primaryColor: "#7f1d1d",
    accentColor: "#eab308",
    backgroundColor: "#fffdfb",
    textColor: "#1c1917",
  },
  {
    name: "Deep Slate & Sky",
    primaryColor: "#0f172a",
    accentColor: "#0284c7",
    backgroundColor: "#ffffff",
    textColor: "#0f172a",
  },
];

export function normalizeHexColor(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(trimmed)) return trimmed;
  if (/^#[0-9a-f]{3}$/.test(trimmed)) {
    return (
      "#" +
      trimmed[1] +
      trimmed[1] +
      trimmed[2] +
      trimmed[2] +
      trimmed[3] +
      trimmed[3]
    );
  }
  return fallback;
}

export function sanitizeCustomCss(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/<\s*\/?\s*(?:style|script)\b[^>]*>/gi, "")
    .replace(/@import\b[^;]*;?/gi, "")
    .replace(/expression\s*\(/gi, "")
    .replace(/javascript\s*:/gi, "")
    .slice(0, 8000);
}

export function isSafeCustomUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 2000) return false;
  return /^(?:\/(?!\/)|#|https?:\/\/|mailto:|tel:)/i.test(trimmed);
}

const VALID_BLOCK_TYPES = new Set<WebDesignCustomBlockType>([
  "heading",
  "paragraph",
  "button",
  "image",
  "card",
  "banner",
  "section",
  "divider",
]);

const VALID_BLOCK_POSITIONS = new Set<WebDesignBlockPosition>([
  "top",
  "bottom",
  "before",
  "after",
]);

export function normalizeWebDesignState(raw: unknown): WebDesignState {
  const source =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const rawTheme =
    source.theme && typeof source.theme === "object"
      ? (source.theme as Record<string, unknown>)
      : {};

  const fontKey =
    typeof rawTheme.fontFamily === "string" &&
    rawTheme.fontFamily in WEB_DESIGN_FONTS
      ? (rawTheme.fontFamily as WebDesignFontKey)
      : DEFAULT_WEB_DESIGN_THEME.fontFamily;

  const radiusStyle =
    rawTheme.radiusStyle === "sharp" ||
    rawTheme.radiusStyle === "rounded" ||
    rawTheme.radiusStyle === "pill" ||
    rawTheme.radiusStyle === "default"
      ? rawTheme.radiusStyle
      : DEFAULT_WEB_DESIGN_THEME.radiusStyle;

  const theme: WebDesignTheme = {
    primaryColor: normalizeHexColor(
      rawTheme.primaryColor,
      DEFAULT_WEB_DESIGN_THEME.primaryColor,
    ),
    accentColor: normalizeHexColor(
      rawTheme.accentColor,
      DEFAULT_WEB_DESIGN_THEME.accentColor,
    ),
    backgroundColor: normalizeHexColor(
      rawTheme.backgroundColor,
      DEFAULT_WEB_DESIGN_THEME.backgroundColor,
    ),
    textColor: normalizeHexColor(
      rawTheme.textColor,
      DEFAULT_WEB_DESIGN_THEME.textColor,
    ),
    fontFamily: fontKey,
    radiusStyle,
    customCss: sanitizeCustomCss(rawTheme.customCss),
  };

  const elements: Record<string, WebDesignElementOverride> = {};
  const rawElements =
    source.elements && typeof source.elements === "object"
      ? (source.elements as Record<string, unknown>)
      : {};

  let count = 0;
  for (const [key, value] of Object.entries(rawElements)) {
    if (count >= 500) break;
    if (!key || key.length > 350 || !value || typeof value !== "object") {
      continue;
    }
    const item = value as Record<string, unknown>;
    const normalized: WebDesignElementOverride = {};

    if (typeof item.text === "string") {
      normalized.text = item.text.slice(0, 4000);
    }
    if (typeof item.color === "string" && /^#[0-9a-f]{3,6}$/i.test(item.color.trim())) {
      normalized.color = normalizeHexColor(item.color, "#0f172a");
    }
    if (
      typeof item.backgroundColor === "string" &&
      /^#[0-9a-f]{3,6}$/i.test(item.backgroundColor.trim())
    ) {
      normalized.backgroundColor = normalizeHexColor(
        item.backgroundColor,
        "#ffffff",
      );
    }
    if (
      typeof item.fontSize === "string" &&
      /^(?:\d{1,3}(?:\.\d+)?px|\d(?:\.\d+)?rem)$/.test(item.fontSize.trim())
    ) {
      normalized.fontSize = item.fontSize.trim();
    }
    if (
      typeof item.fontWeight === "string" &&
      /^(?:400|500|600|700|800|normal|medium|semibold|bold|extrabold)$/.test(
        item.fontWeight.trim(),
      )
    ) {
      normalized.fontWeight = item.fontWeight.trim();
    }
    if (
      item.textAlign === "left" ||
      item.textAlign === "center" ||
      item.textAlign === "right"
    ) {
      normalized.textAlign = item.textAlign;
    }
    if (
      typeof item.imageUrl === "string" &&
      item.imageUrl.trim().length > 0 &&
      item.imageUrl.trim().length <= 2000 &&
      /^(?:\/|https?:\/\/)/i.test(item.imageUrl.trim())
    ) {
      normalized.imageUrl = item.imageUrl.trim();
    }
    if (item.hidden === true) {
      normalized.hidden = true;
    }
    if (item.deleted === true) {
      normalized.deleted = true;
    }
    if (typeof item.label === "string" && item.label.trim()) {
      normalized.label = item.label.trim().slice(0, 120);
    }

    if (Object.keys(normalized).length > 0) {
      elements[key] = normalized;
      count += 1;
    }
  }

  const customBlocks: WebDesignCustomBlock[] = [];
  const rawBlocks = Array.isArray(source.customBlocks) ? source.customBlocks : [];
  const seenIds = new Set<string>();

  for (const rawBlock of rawBlocks) {
    if (customBlocks.length >= 150) break;
    if (!rawBlock || typeof rawBlock !== "object") continue;
    const item = rawBlock as Record<string, unknown>;

    const id =
      typeof item.id === "string" &&
      /^[a-zA-Z0-9_-]{3,80}$/.test(item.id.trim())
        ? item.id.trim()
        : "";
    if (!id || seenIds.has(id)) continue;

    const type =
      typeof item.type === "string" &&
      VALID_BLOCK_TYPES.has(item.type as WebDesignCustomBlockType)
        ? (item.type as WebDesignCustomBlockType)
        : null;
    if (!type) continue;

    const rawPage = typeof item.pagePath === "string" ? item.pagePath.trim() : "/";
    const pagePath =
      rawPage === "global"
        ? "global"
        : rawPage.startsWith("/") && rawPage.length <= 150
          ? rawPage
          : "/";

    const position =
      typeof item.position === "string" &&
      VALID_BLOCK_POSITIONS.has(item.position as WebDesignBlockPosition)
        ? (item.position as WebDesignBlockPosition)
        : "bottom";

    const block: WebDesignCustomBlock = {
      id,
      type,
      pagePath,
      position,
    };

    if (
      (position === "before" || position === "after") &&
      typeof item.anchorKey === "string" &&
      item.anchorKey.trim().length > 0 &&
      item.anchorKey.trim().length <= 350
    ) {
      block.anchorKey = item.anchorKey.trim();
    } else if (position === "before" || position === "after") {
      block.position = "bottom";
    }

    if (typeof item.eyebrow === "string" && item.eyebrow.trim()) {
      block.eyebrow = item.eyebrow.slice(0, 120);
    }
    if (typeof item.title === "string" && item.title.trim()) {
      block.title = item.title.slice(0, 400);
    }
    if (typeof item.body === "string" && item.body.trim()) {
      block.body = item.body.slice(0, 4000);
    }
    if (typeof item.buttonText === "string" && item.buttonText.trim()) {
      block.buttonText = item.buttonText.slice(0, 120);
    }
    if (isSafeCustomUrl(item.buttonUrl)) {
      block.buttonUrl = item.buttonUrl.trim();
    }
    if (
      typeof item.imageUrl === "string" &&
      item.imageUrl.trim().length > 0 &&
      item.imageUrl.trim().length <= 2000 &&
      /^(?:\/(?!\/)|https?:\/\/)/i.test(item.imageUrl.trim())
    ) {
      block.imageUrl = item.imageUrl.trim();
    }
    if (typeof item.badge === "string" && item.badge.trim()) {
      block.badge = item.badge.slice(0, 60);
    }
    if (typeof item.icon === "string" && item.icon.trim()) {
      block.icon = item.icon.slice(0, 16);
    }
    if (
      typeof item.textColor === "string" &&
      /^#[0-9a-f]{3,6}$/i.test(item.textColor.trim())
    ) {
      block.textColor = normalizeHexColor(item.textColor, "#0f172a");
    }
    if (
      typeof item.backgroundColor === "string" &&
      /^#[0-9a-f]{3,6}$/i.test(item.backgroundColor.trim())
    ) {
      block.backgroundColor = normalizeHexColor(item.backgroundColor, "#ffffff");
    }
    if (
      typeof item.accentColor === "string" &&
      /^#[0-9a-f]{3,6}$/i.test(item.accentColor.trim())
    ) {
      block.accentColor = normalizeHexColor(item.accentColor, "#d9922b");
    }
    if (
      item.textAlign === "left" ||
      item.textAlign === "center" ||
      item.textAlign === "right"
    ) {
      block.textAlign = item.textAlign;
    }

    seenIds.add(id);
    customBlocks.push(block);
  }

  return { theme, elements, customBlocks };
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = normalizeHexColor(hex, "#0b3b3c").slice(1);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function mixHex(baseHex: string, targetHex: string, ratio: number): string {
  const [r1, g1, b1] = hexToRgb(baseHex);
  const [r2, g2, b2] = hexToRgb(targetHex);
  const r = Math.round(r1 + (r2 - r1) * ratio);
  const g = Math.round(g1 + (g2 - g1) * ratio);
  const b = Math.round(b1 + (b2 - b1) * ratio);
  return (
    "#" +
    [r, g, b]
      .map((n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, "0"))
      .join("")
  );
}

export function buildThemeCssText(theme: WebDesignTheme): string {
  const rules: string[] = [];
  const rootVars: string[] = [];

  if (theme.primaryColor !== DEFAULT_WEB_DESIGN_THEME.primaryColor) {
    const p = theme.primaryColor;
    rootVars.push(`--color-navy-50: ${mixHex(p, "#ffffff", 0.92)};`);
    rootVars.push(`--color-navy-100: ${mixHex(p, "#ffffff", 0.82)};`);
    rootVars.push(`--color-navy-200: ${mixHex(p, "#ffffff", 0.65)};`);
    rootVars.push(`--color-navy-300: ${mixHex(p, "#ffffff", 0.45)};`);
    rootVars.push(`--color-navy-400: ${mixHex(p, "#ffffff", 0.28)};`);
    rootVars.push(`--color-navy-500: ${mixHex(p, "#ffffff", 0.16)};`);
    rootVars.push(`--color-navy-600: ${mixHex(p, "#ffffff", 0.08)};`);
    rootVars.push(`--color-navy-700: ${mixHex(p, "#ffffff", 0.03)};`);
    rootVars.push(`--color-navy-800: ${p};`);
    rootVars.push(`--color-navy-900: ${mixHex(p, "#000000", 0.3)};`);
  }

  if (theme.accentColor !== DEFAULT_WEB_DESIGN_THEME.accentColor) {
    const a = theme.accentColor;
    rootVars.push(`--color-gold-50: ${mixHex(a, "#ffffff", 0.92)};`);
    rootVars.push(`--color-gold-100: ${mixHex(a, "#ffffff", 0.8)};`);
    rootVars.push(`--color-gold-200: ${mixHex(a, "#ffffff", 0.58)};`);
    rootVars.push(`--color-gold-300: ${mixHex(a, "#ffffff", 0.25)};`);
    rootVars.push(`--color-gold-400: ${a};`);
    rootVars.push(`--color-gold-500: ${mixHex(a, "#000000", 0.12)};`);
    rootVars.push(`--color-gold-600: ${mixHex(a, "#000000", 0.26)};`);
    rootVars.push(`--color-gold-700: ${mixHex(a, "#000000", 0.42)};`);
  }

  if (theme.fontFamily !== "system") {
    const font = WEB_DESIGN_FONTS[theme.fontFamily];
    if (font) {
      rootVars.push(`--font-sans: ${font.stack};`);
    }
  }

  if (rootVars.length > 0) {
    rules.push(`:root {\n  ${rootVars.join("\n  ")}\n}`);
  }

  if (
    theme.backgroundColor !== DEFAULT_WEB_DESIGN_THEME.backgroundColor ||
    theme.textColor !== DEFAULT_WEB_DESIGN_THEME.textColor
  ) {
    const bodyProps: string[] = [];
    if (theme.backgroundColor !== DEFAULT_WEB_DESIGN_THEME.backgroundColor) {
      bodyProps.push(`background-color: ${theme.backgroundColor} !important;`);
    }
    if (theme.textColor !== DEFAULT_WEB_DESIGN_THEME.textColor) {
      bodyProps.push(`color: ${theme.textColor};`);
    }
    rules.push(
      `.site-web-design-root {\n  ${bodyProps.join("\n  ")}\n}`,
    );
  }

  if (theme.radiusStyle === "sharp") {
    rules.push(
      `.site-web-design-root :is(a, button, article, aside, .rounded-xl, .rounded-2xl, .rounded-3xl) { border-radius: 2px !important; }`,
    );
  } else if (theme.radiusStyle === "rounded") {
    rules.push(
      `.site-web-design-root :is(article, aside) { border-radius: 1.5rem !important; }`,
    );
  } else if (theme.radiusStyle === "pill") {
    rules.push(
      `.site-web-design-root :is(button, a.rounded-lg, a.rounded-xl) { border-radius: 9999px !important; }`,
    );
  }

  if (theme.customCss.trim()) {
    rules.push(theme.customCss);
  }

  return rules.join("\n\n");
}
