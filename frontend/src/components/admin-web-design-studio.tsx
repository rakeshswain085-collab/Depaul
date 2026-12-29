"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { compressImageForUpload } from "@/lib/client-image-compress";
import {
  DEFAULT_SITE_IMAGES,
  SITE_IMAGE_SLOTS,
  type SiteImageKey,
} from "@/lib/site-images";
import {
  DEFAULT_WEB_DESIGN_STATE,
  WEB_DESIGN_BLOCK_TEMPLATES,
  WEB_DESIGN_FONTS,
  WEB_DESIGN_PAGES,
  WEB_DESIGN_PRESETS,
  type WebDesignBlockPosition,
  type WebDesignCustomBlock,
  type WebDesignCustomBlockType,
  type WebDesignElementOverride,
  type WebDesignFontKey,
  type WebDesignRadiusStyle,
  type WebDesignState,
} from "@/lib/web-design-schema";
import type { WebsiteSettings } from "@/lib/website-settings-schema";

type SelectedElement = {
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

type InspectorTab = "element" | "add" | "theme" | "settings" | "images";

type Props = {
  initialDesign: WebDesignState;
  initialSettings: WebsiteSettings;
  initialImages: Record<SiteImageKey, string>;
  updatedAt: string | null;
  updatedBy: string;
};

function createBlockId(): string {
  return `blk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function AdminWebDesignStudio({
  initialDesign,
  initialSettings,
  initialImages,
  updatedAt,
  updatedBy,
}: Props) {
  const [design, setDesign] = useState<WebDesignState>(initialDesign);
  const [settings, setSettings] = useState<WebsiteSettings>(initialSettings);
  const [siteImages, setSiteImages] =
    useState<Record<SiteImageKey, string>>(initialImages);
  const [currentPath, setCurrentPath] = useState<string>("/");
  const [mode, setMode] = useState<"edit" | "navigate">("edit");
  const [viewport, setViewport] = useState<"desktop" | "tablet" | "mobile">(
    "desktop",
  );
  const [fullscreen, setFullscreen] = useState(true);
  const [tab, setTab] = useState<InspectorTab>("element");
  const [selected, setSelected] = useState<SelectedElement | null>(null);
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);

  // Add-block placement options
  const [insertPosition, setInsertPosition] =
    useState<WebDesignBlockPosition>("bottom");
  const [insertScope, setInsertScope] = useState<"page" | "global">("page");
  const [insertAnchorKey, setInsertAnchorKey] = useState<string>("");
  const [insertAnchorLabel, setInsertAnchorLabel] = useState<string>("");

  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [designDirty, setDesignDirty] = useState(false);
  const [settingsDirty, setSettingsDirty] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(updatedAt);
  const [lastSavedBy, setLastSavedBy] = useState<string>(updatedBy);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const postToIframe = useCallback((type: string, payload: unknown) => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    win.postMessage({ type, payload }, window.location.origin);
  }, []);

  // Push live previews to iframe whenever design or settings change
  useEffect(() => {
    postToIframe("WD_PREVIEW_DESIGN", design);
  }, [design, postToIframe]);

  useEffect(() => {
    postToIframe("WD_PREVIEW_SETTINGS", settings);
  }, [settings, postToIframe]);

  useEffect(() => {
    postToIframe("WD_SET_MODE", mode);
  }, [mode, postToIframe]);

  const deleteNativeElement = useCallback(
    (key: string, label?: string) => {
      setDesign((prev) => ({
        ...prev,
        elements: {
          ...prev.elements,
          [key]: {
            ...(prev.elements[key] ?? {}),
            deleted: true,
            hidden: true,
            label:
              label ||
              prev.elements[key]?.label ||
              key.split(">").pop() ||
              "Element",
          },
        },
      }));
      setSelected((prev) => (prev && prev.key === key ? null : prev));
      postToIframe("WD_SELECT_KEY", null);
      setDesignDirty(true);
      setStatusMessage(
        "Element deleted from preview. Click Save Changes to DB to persist (or restore anytime from + Add tab).",
      );
    },
    [postToIframe],
  );

  const deleteCustomBlock = useCallback(
    (blockId: string) => {
      setDesign((prev) => ({
        ...prev,
        customBlocks: prev.customBlocks.filter((b) => b.id !== blockId),
      }));
      setSelectedBlockId((prev) => (prev === blockId ? null : prev));
      postToIframe("WD_SELECT_BLOCK", null);
      setDesignDirty(true);
      setStatusMessage("Added block deleted. Click Save Changes to DB to persist.");
    },
    [postToIframe],
  );

  // Listen to messages from the live public website iframe
  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      const data = event.data as
        | { type?: string; pathname?: string; payload?: unknown }
        | undefined;
      if (!data?.type) return;

      if (data.type === "WD_IFRAME_READY") {
        if (typeof data.pathname === "string") {
          setCurrentPath(data.pathname);
        }
        postToIframe("WD_PREVIEW_DESIGN", design);
        postToIframe("WD_PREVIEW_SETTINGS", settings);
        postToIframe("WD_SET_MODE", mode);
      } else if (data.type === "WD_ELEMENT_SELECTED" && data.payload) {
        const info = data.payload as SelectedElement;
        setSelectedBlockId(null);
        setSelected(info);
        setInsertAnchorKey(info.key);
        setInsertAnchorLabel(info.label || info.tagName);
        setTab("element");
      } else if (data.type === "WD_BLOCK_SELECTED" && data.payload) {
        const { blockId } = data.payload as { blockId?: string };
        if (blockId) {
          setSelected(null);
          setSelectedBlockId(blockId);
          setTab("element");
        }
      } else if (data.type === "WD_INLINE_TEXT_CHANGE" && data.payload) {
        const { key, settingKey, text } = data.payload as {
          key: string;
          settingKey?: string;
          text: string;
        };

        if (
          settingKey &&
          settingKey in settings &&
          typeof settings[settingKey as keyof WebsiteSettings] === "string"
        ) {
          const typedKey = settingKey as keyof WebsiteSettings;
          setSettings((prev) => ({ ...prev, [typedKey]: text }));
          setSettingsDirty(true);
        } else {
          setDesign((prev) => ({
            ...prev,
            elements: {
              ...prev.elements,
              [key]: {
                ...(prev.elements[key] ?? {}),
                text,
              },
            },
          }));
          setDesignDirty(true);
        }

        setSelected((prev) =>
          prev && prev.key === key
            ? {
                ...prev,
                text,
                override: { ...prev.override, text },
              }
            : prev,
        );
      } else if (data.type === "WD_BLOCK_INLINE_TEXT_CHANGE" && data.payload) {
        const { blockId, field, text } = data.payload as {
          blockId?: string;
          field?: string;
          text?: string;
        };
        if (
          blockId &&
          typeof text === "string" &&
          (field === "title" ||
            field === "body" ||
            field === "eyebrow" ||
            field === "buttonText" ||
            field === "badge")
        ) {
          setDesign((prev) => ({
            ...prev,
            customBlocks: prev.customBlocks.map((b) =>
              b.id === blockId ? { ...b, [field]: text } : b,
            ),
          }));
          setDesignDirty(true);
        }
      } else if (data.type === "WD_QUICK_ACTION" && data.payload) {
        const { action, key, blockId } = data.payload as {
          action?: "add-after" | "delete";
          key?: string | null;
          blockId?: string | null;
        };

        if (action === "delete") {
          if (blockId) {
            deleteCustomBlock(blockId);
          } else if (key) {
            deleteNativeElement(key, selected?.label);
          }
        } else if (action === "add-after") {
          if (key) {
            setInsertPosition("after");
            setInsertAnchorKey(key);
            setInsertAnchorLabel(selected?.label || key.split(">").pop() || "Element");
          } else {
            setInsertPosition("bottom");
          }
          setTab("add");
        }
      }
    }

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [
    design,
    settings,
    mode,
    postToIframe,
    deleteCustomBlock,
    deleteNativeElement,
    selected?.label,
  ]);

  function navigateIframe(path: string) {
    setCurrentPath(path);
    setSelected(null);
    setSelectedBlockId(null);
    setInsertAnchorKey("");
    setInsertAnchorLabel("");
    if (insertPosition === "before" || insertPosition === "after") {
      setInsertPosition("bottom");
    }
    postToIframe("WD_NAVIGATE", path);
  }

  function updateSelectedOverride(patch: Partial<WebDesignElementOverride>) {
    if (!selected) return;
    const key = selected.key;
    setDesign((prev) => {
      const merged: WebDesignElementOverride = {
        ...(prev.elements[key] ?? {}),
        ...patch,
      };
      for (const prop of Object.keys(merged) as Array<
        keyof WebDesignElementOverride
      >) {
        const val = merged[prop];
        if (val === undefined || val === "" || val === false) {
          delete merged[prop];
        }
      }
      const nextElements = { ...prev.elements };
      if (Object.keys(merged).length === 0) {
        delete nextElements[key];
      } else {
        nextElements[key] = merged;
      }
      return { ...prev, elements: nextElements };
    });
    setSelected((prev) =>
      prev && prev.key === key
        ? {
            ...prev,
            text: typeof patch.text === "string" ? patch.text : prev.text,
            imageUrl:
              typeof patch.imageUrl === "string" ? patch.imageUrl : prev.imageUrl,
            override: { ...prev.override, ...patch },
          }
        : prev,
    );
    setDesignDirty(true);
    setStatusMessage("");
  }

  function updateSelectedText(nextText: string) {
    if (!selected) return;
    if (
      selected.settingKey &&
      selected.settingKey in settings &&
      typeof settings[selected.settingKey as keyof WebsiteSettings] === "string"
    ) {
      const k = selected.settingKey as keyof WebsiteSettings;
      setSettings((prev) => ({ ...prev, [k]: nextText }));
      setSelected((prev) => (prev ? { ...prev, text: nextText } : prev));
      setSettingsDirty(true);
      setStatusMessage("");
      return;
    }
    updateSelectedOverride({ text: nextText });
  }

  function resetSelectedElement() {
    if (!selected) return;
    const key = selected.key;
    setDesign((prev) => {
      const nextElements = { ...prev.elements };
      delete nextElements[key];
      return { ...prev, elements: nextElements };
    });
    setSelected(null);
    postToIframe("WD_SELECT_KEY", null);
    setDesignDirty(true);
  }

  function restoreDeletedElement(key: string) {
    setDesign((prev) => {
      const existing = prev.elements[key];
      if (!existing) return prev;
      const next = { ...existing };
      delete next.deleted;
      delete next.hidden;
      delete next.label;
      const nextElements = { ...prev.elements };
      if (Object.keys(next).length === 0) {
        delete nextElements[key];
      } else {
        nextElements[key] = next;
      }
      return { ...prev, elements: nextElements };
    });
    setDesignDirty(true);
    setStatusMessage("Deleted element restored. Click Save Changes to DB to persist.");
  }

  function handleAddBlock(type: WebDesignCustomBlockType) {
    const template = WEB_DESIGN_BLOCK_TEMPLATES.find((t) => t.type === type);
    if (!template) return;

    const useAnchor =
      (insertPosition === "before" || insertPosition === "after") &&
      Boolean(insertAnchorKey);

    const newBlock: WebDesignCustomBlock = {
      ...template.defaults,
      id: createBlockId(),
      pagePath: insertScope === "global" ? "global" : currentPath,
      position: useAnchor
        ? insertPosition
        : insertPosition === "top"
          ? "top"
          : "bottom",
      anchorKey: useAnchor ? insertAnchorKey : undefined,
    };

    setDesign((prev) => ({
      ...prev,
      customBlocks: [...prev.customBlocks, newBlock],
    }));
    setSelected(null);
    setSelectedBlockId(newBlock.id);
    postToIframe("WD_SELECT_BLOCK", newBlock.id);
    setTab("element");
    setDesignDirty(true);
    setStatusMessage(`Added "${template.label}". Customize it on the right & save to DB.`);
  }

  function updateSelectedBlock(patch: Partial<WebDesignCustomBlock>) {
    if (!selectedBlockId) return;
    setDesign((prev) => ({
      ...prev,
      customBlocks: prev.customBlocks.map((block) => {
        if (block.id !== selectedBlockId) return block;
        const merged: WebDesignCustomBlock = { ...block, ...patch };
        if (merged.position !== "before" && merged.position !== "after") {
          delete merged.anchorKey;
        }
        return merged;
      }),
    }));
    setDesignDirty(true);
    setStatusMessage("");
  }

  function moveCustomBlock(blockId: string, direction: -1 | 1) {
    setDesign((prev) => {
      const idx = prev.customBlocks.findIndex((b) => b.id === blockId);
      if (idx === -1) return prev;
      const nextIdx = idx + direction;
      if (nextIdx < 0 || nextIdx >= prev.customBlocks.length) return prev;
      const copy = [...prev.customBlocks];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return { ...prev, customBlocks: copy };
    });
    setDesignDirty(true);
  }

  async function handleSaveAll() {
    setSaving(true);
    setErrorMessage("");
    setStatusMessage("");
    try {
      if (designDirty || !settingsDirty) {
        const res = await fetch("/api/admin/web-design", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ design }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || "Unable to save web design.");
        }
        setDesign(data.design);
        setLastSavedAt(data.updatedAt);
        setLastSavedBy(data.updatedBy);
        setDesignDirty(false);
      }

      if (settingsDirty) {
        const res = await fetch("/api/admin/settings", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ settings }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || "Unable to save school settings.");
        }
        setSettings(data.settings);
        setLastSavedAt(data.updatedAt);
        setLastSavedBy(data.updatedBy);
        setSettingsDirty(false);
      }

      setStatusMessage("All changes saved to database & published live.");
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to save changes.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleResetPage() {
    if (
      !window.confirm(
        `Reset all custom manual edits and added blocks on page "${currentPath}"?`,
      )
    ) {
      return;
    }
    setSaving(true);
    setErrorMessage("");
    setStatusMessage("");
    try {
      const res = await fetch("/api/admin/web-design", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset-page", pathname: currentPath }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Unable to reset page.");
      }
      setDesign(data.design);
      setSelected(null);
      setSelectedBlockId(null);
      setDesignDirty(false);
      setStatusMessage(`Page "${currentPath}" reset to defaults.`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Unable to reset page.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleResetAllDesign() {
    if (
      !window.confirm(
        "Reset ALL theme colors, fonts, custom CSS, added blocks, and manual element edits across the entire website?",
      )
    ) {
      return;
    }
    setSaving(true);
    setErrorMessage("");
    setStatusMessage("");
    try {
      const res = await fetch("/api/admin/web-design", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset" }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Unable to reset design.");
      }
      setDesign(DEFAULT_WEB_DESIGN_STATE);
      setSelected(null);
      setSelectedBlockId(null);
      setDesignDirty(false);
      setStatusMessage("Website design reset to school defaults.");
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Unable to reset design.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSlotImageUpload(slot: SiteImageKey, file: File) {
    setUploadingImage(true);
    setErrorMessage("");
    setStatusMessage("");
    try {
      const compressedFile = await compressImageForUpload(file, {
        maxDimension: 2400,
        maxBytes: 2.5 * 1024 * 1024,
      });
      const fd = new FormData();
      fd.append("slot", slot);
      fd.append("file", compressedFile);
      const res = await fetch("/api/admin/site-images", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.imageUrl) {
        throw new Error(data.message || "Unable to upload image.");
      }
      const nextUrl = `${data.imageUrl}?v=${Date.now()}`;
      setSiteImages((prev) => ({ ...prev, [slot]: nextUrl }));
      postToIframe("WD_PREVIEW_SITE_IMAGE", { slot, imageUrl: nextUrl });
      setSelected((prev) =>
        prev && prev.siteImageSlot === slot
          ? { ...prev, imageUrl: nextUrl }
          : prev,
      );
      setStatusMessage("Image uploaded & updated in database.");
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Image upload failed.",
      );
    } finally {
      setUploadingImage(false);
    }
  }

  async function handleCustomImageUpload(file: File, target: "element" | "block") {
    setUploadingImage(true);
    setErrorMessage("");
    setStatusMessage("");
    try {
      const compressedFile = await compressImageForUpload(file, {
        maxDimension: 2400,
        maxBytes: 2.5 * 1024 * 1024,
      });
      const fd = new FormData();
      fd.append("file", compressedFile);
      const res = await fetch("/api/admin/web-design/upload-image", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.imageUrl) {
        throw new Error(data.message || "Unable to upload image.");
      }
      if (target === "block") {
        updateSelectedBlock({ imageUrl: data.imageUrl });
      } else if (selected) {
        updateSelectedOverride({ imageUrl: data.imageUrl });
      }
      setStatusMessage("Image uploaded. Click Save Changes to DB to persist.");
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Image upload failed.",
      );
    } finally {
      setUploadingImage(false);
    }
  }

  const hasUnsaved = designDirty || settingsDirty;
  const overrideCount = Object.keys(design.elements).length;
  const selectedBlock = selectedBlockId
    ? design.customBlocks.find((b) => b.id === selectedBlockId) ?? null
    : null;
  const activePageBlocks = design.customBlocks.filter(
    (b) => b.pagePath === currentPath || b.pagePath === "global",
  );
  const deletedElements = Object.entries(design.elements).filter(
    ([, ov]) => ov.deleted || ov.hidden,
  );

  const containerClass = fullscreen
    ? "fixed inset-0 z-50 flex flex-col bg-slate-100 text-slate-900"
    : "flex h-[calc(100vh-4rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 text-slate-900 shadow-sm";

  const frameWidthClass =
    viewport === "mobile"
      ? "w-[390px] max-w-full"
      : viewport === "tablet"
        ? "w-[768px] max-w-full"
        : "w-full";

  return (
    <div className={containerClass}>
      {/* Top Studio Bar */}
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-950 px-3 py-2.5 text-white sm:px-4">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/dashboard"
            className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-800"
          >
            ← Admin
          </Link>

          <div className="hidden sm:block">
            <p className="text-xs font-bold text-amber-400">
              Manual Web Design Studio
            </p>
            <p className="text-[10px] text-slate-400">
              Click any element to edit or delete, or add new blocks anywhere
            </p>
          </div>

          {/* Edit vs Browse toggle */}
          <div className="flex rounded-lg border border-slate-700 bg-slate-900 p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setMode("edit")}
              className={`rounded-md px-2.5 py-1 transition ${
                mode === "edit"
                  ? "bg-amber-400 text-slate-950"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              ✏️ Edit Page
            </button>
            <button
              type="button"
              onClick={() => setMode("navigate")}
              className={`rounded-md px-2.5 py-1 transition ${
                mode === "navigate"
                  ? "bg-sky-400 text-slate-950"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              🧭 Browse Links
            </button>
          </div>

          {/* Quick + Add Block button */}
          <button
            type="button"
            onClick={() => setTab("add")}
            className={`rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
              tab === "add"
                ? "bg-emerald-400 text-slate-950"
                : "border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
            }`}
          >
            + Add Block
          </button>

          {/* Page switcher */}
          <select
            aria-label="Select public website page"
            value={currentPath}
            onChange={(e) => navigateIframe(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white focus:border-amber-400 focus:outline-none"
          >
            {WEB_DESIGN_PAGES.map((page) => (
              <option key={page.path} value={page.path}>
                {page.label} ({page.path})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Viewport switcher */}
          <div className="hidden rounded-lg border border-slate-700 bg-slate-900 p-0.5 text-[11px] font-semibold lg:flex">
            {(["desktop", "tablet", "mobile"] as const).map((vp) => (
              <button
                key={vp}
                type="button"
                onClick={() => setViewport(vp)}
                className={`rounded-md px-2 py-1 capitalize transition ${
                  viewport === vp
                    ? "bg-slate-700 text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {vp}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setFullscreen((f) => !f)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-800"
          >
            {fullscreen ? "Exit Fullscreen" : "Fullscreen"}
          </button>

          <a
            href={currentPath}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-800"
          >
            Live Site ↗
          </a>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveAll()}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-extrabold transition disabled:opacity-60 ${
              hasUnsaved
                ? "bg-amber-400 text-slate-950 shadow-md hover:bg-amber-300"
                : "bg-emerald-500 text-slate-950 hover:bg-emerald-400"
            }`}
          >
            {hasUnsaved && (
              <span className="h-2 w-2 rounded-full bg-red-600" />
            )}
            {saving
              ? "Saving..."
              : hasUnsaved
                ? "Save Changes to DB"
                : "Saved in DB"}
          </button>
        </div>
      </header>

      {/* Feedback Banner */}
      {(errorMessage || statusMessage) && (
        <div
          className={`flex items-center justify-between px-4 py-1.5 text-xs font-semibold ${
            errorMessage
              ? "bg-red-100 text-red-800"
              : "bg-emerald-100 text-emerald-900"
          }`}
        >
          <span>{errorMessage || statusMessage}</span>
          <button
            type="button"
            onClick={() => {
              setErrorMessage("");
              setStatusMessage("");
            }}
            className="ml-4 underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Split Body */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Live Public Website Preview Iframe */}
        <div className="flex min-h-0 flex-1 flex-col items-center justify-start overflow-auto bg-slate-200 p-2 sm:p-4">
          <div
            className={`${frameWidthClass} h-full min-h-[540px] overflow-hidden rounded-xl border border-slate-300 bg-white shadow-xl transition-all duration-200`}
          >
            <iframe
              ref={iframeRef}
              title="Live Public Website Manual Designer"
              src="/?__web_design_edit=1"
              className="h-full w-full border-0 bg-white"
            />
          </div>
        </div>

        {/* Right Inspector Sidebar */}
        <aside className="flex h-[42vh] w-full shrink-0 flex-col border-t border-slate-300 bg-white lg:h-full lg:w-[25rem] lg:border-l lg:border-t-0">
          {/* Inspector Tabs */}
          <div className="grid grid-cols-5 border-b border-slate-200 bg-slate-50 text-[11px] font-bold">
            {(
              [
                ["element", "Element"],
                ["add", "+ Add"],
                ["theme", "Theme"],
                ["settings", "Details"],
                ["images", "Images"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`border-b-2 py-2.5 transition ${
                  tab === key
                    ? "border-amber-500 bg-white text-slate-900"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-4 space-y-5">
            {/* TAB 1: SELECTED ELEMENT OR CUSTOM BLOCK */}
            {tab === "element" && (
              <>
                {selectedBlock ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-100 p-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-emerald-600 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                            Added: {selectedBlock.type}
                          </span>
                          <span className="rounded bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                            {selectedBlock.pagePath === "global"
                              ? "All Pages"
                              : selectedBlock.pagePath}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteCustomBlock(selectedBlock.id)}
                        className="shrink-0 rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-red-700"
                      >
                        🗑️ Delete
                      </button>
                    </div>

                    {/* Placement & Order */}
                    <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 p-3">
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600">
                          Show On
                        </label>
                        <select
                          value={selectedBlock.pagePath}
                          onChange={(e) =>
                            updateSelectedBlock({ pagePath: e.target.value })
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                        >
                          <option value={currentPath}>
                            This Page ({currentPath})
                          </option>
                          <option value="global">All Pages (Global)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600">
                          Position
                        </label>
                        <select
                          value={selectedBlock.position}
                          onChange={(e) =>
                            updateSelectedBlock({
                              position: e.target.value as WebDesignBlockPosition,
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                        >
                          <option value="top">Top of Page</option>
                          <option value="bottom">Bottom of Page</option>
                          {selectedBlock.anchorKey && (
                            <>
                              <option value="before">Before Element</option>
                              <option value="after">After Element</option>
                            </>
                          )}
                        </select>
                      </div>
                    </div>

                    {/* Fields by block type */}
                    {(selectedBlock.type === "heading" ||
                      selectedBlock.type === "section") && (
                      <div>
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                          Eyebrow Label
                        </label>
                        <input
                          type="text"
                          value={selectedBlock.eyebrow ?? ""}
                          onChange={(e) =>
                            updateSelectedBlock({ eyebrow: e.target.value })
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                        />
                      </div>
                    )}

                    {(selectedBlock.type === "card" ||
                      selectedBlock.type === "banner") && (
                      <div className="grid grid-cols-2 gap-2">
                        {selectedBlock.type === "card" && (
                          <div>
                            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                              Icon / Emoji
                            </label>
                            <input
                              type="text"
                              value={selectedBlock.icon ?? ""}
                              onChange={(e) =>
                                updateSelectedBlock({ icon: e.target.value })
                              }
                              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                            />
                          </div>
                        )}
                        <div
                          className={
                            selectedBlock.type === "banner" ? "col-span-2" : ""
                          }
                        >
                          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                            Badge Text
                          </label>
                          <input
                            type="text"
                            value={selectedBlock.badge ?? ""}
                            onChange={(e) =>
                              updateSelectedBlock({ badge: e.target.value })
                            }
                            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                          />
                        </div>
                      </div>
                    )}

                    {selectedBlock.type !== "paragraph" &&
                      selectedBlock.type !== "button" &&
                      selectedBlock.type !== "divider" && (
                        <div>
                          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                            Heading / Title
                          </label>
                          <input
                            type="text"
                            value={selectedBlock.title ?? ""}
                            onChange={(e) =>
                              updateSelectedBlock({ title: e.target.value })
                            }
                            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                          />
                        </div>
                      )}

                    {selectedBlock.type !== "heading" &&
                      selectedBlock.type !== "button" &&
                      selectedBlock.type !== "divider" && (
                        <div>
                          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                            Body / Description
                          </label>
                          <textarea
                            rows={3}
                            value={selectedBlock.body ?? ""}
                            onChange={(e) =>
                              updateSelectedBlock({ body: e.target.value })
                            }
                            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                          />
                        </div>
                      )}

                    {(selectedBlock.type === "button" ||
                      selectedBlock.type === "card" ||
                      selectedBlock.type === "banner" ||
                      selectedBlock.type === "section") && (
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                            Button Label
                          </label>
                          <input
                            type="text"
                            placeholder="Optional button"
                            value={selectedBlock.buttonText ?? ""}
                            onChange={(e) =>
                              updateSelectedBlock({
                                buttonText: e.target.value,
                              })
                            }
                            className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                            Button Link URL
                          </label>
                          <input
                            type="text"
                            placeholder="/admission or https://..."
                            value={selectedBlock.buttonUrl ?? ""}
                            onChange={(e) =>
                              updateSelectedBlock({ buttonUrl: e.target.value })
                            }
                            className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                          />
                        </div>
                      </div>
                    )}

                    {(selectedBlock.type === "image" ||
                      selectedBlock.type === "section") && (
                      <div className="space-y-2 rounded-xl border border-slate-200 p-3">
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700">
                          Block Image
                        </label>
                        {selectedBlock.imageUrl && (
                          <div className="h-28 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={selectedBlock.imageUrl}
                              alt={selectedBlock.title || "Block preview"}
                              className="h-full w-full object-cover"
                            />
                          </div>
                        )}
                        <input
                          type="text"
                          placeholder="/images/... or https://..."
                          value={selectedBlock.imageUrl ?? ""}
                          onChange={(e) =>
                            updateSelectedBlock({ imageUrl: e.target.value })
                          }
                          className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                        />
                        <label className="block cursor-pointer rounded-lg bg-slate-900 px-3 py-1.5 text-center text-xs font-bold text-white hover:bg-slate-800">
                          {uploadingImage
                            ? "Uploading..."
                            : "Upload Photo for Block"}
                          <input
                            type="file"
                            accept="image/*"
                            disabled={uploadingImage}
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = "";
                              if (file) {
                                void handleCustomImageUpload(file, "block");
                              }
                            }}
                          />
                        </label>
                      </div>
                    )}

                    {/* Colors for block */}
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600">
                          Text
                        </label>
                        <input
                          type="color"
                          value={selectedBlock.textColor || "#0f172a"}
                          onChange={(e) =>
                            updateSelectedBlock({ textColor: e.target.value })
                          }
                          className="mt-1 h-8 w-full cursor-pointer rounded border border-slate-300 bg-white p-0.5"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600">
                          Background
                        </label>
                        <input
                          type="color"
                          value={selectedBlock.backgroundColor || "#ffffff"}
                          onChange={(e) =>
                            updateSelectedBlock({
                              backgroundColor: e.target.value,
                            })
                          }
                          className="mt-1 h-8 w-full cursor-pointer rounded border border-slate-300 bg-white p-0.5"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600">
                          Accent
                        </label>
                        <input
                          type="color"
                          value={selectedBlock.accentColor || "#d9922b"}
                          onChange={(e) =>
                            updateSelectedBlock({
                              accentColor: e.target.value,
                            })
                          }
                          className="mt-1 h-8 w-full cursor-pointer rounded border border-slate-300 bg-white p-0.5"
                        />
                      </div>
                    </div>

                    {selectedBlock.type !== "divider" && (
                      <div>
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                          Alignment
                        </label>
                        <div className="mt-1 grid grid-cols-3 gap-1.5 text-xs">
                          {(["left", "center", "right"] as const).map((al) => (
                            <button
                              key={al}
                              type="button"
                              onClick={() =>
                                updateSelectedBlock({ textAlign: al })
                              }
                              className={`rounded-lg border py-1.5 font-semibold capitalize transition ${
                                (selectedBlock.textAlign || "left") === al
                                  ? "border-amber-500 bg-amber-50 text-amber-900"
                                  : "border-slate-300 bg-white text-slate-700"
                              }`}
                            >
                              {al}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : !selected ? (
                  <div className="space-y-4">
                    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center">
                      <p className="text-sm font-bold text-slate-800">
                        Click any element on the website
                      </p>
                      <p className="mt-2 text-xs leading-5 text-slate-600">
                        Click any heading, text, card, section, button, or
                        image in the preview to edit, move, or{" "}
                        <strong>delete</strong> it.
                      </p>
                      <p className="mt-2 text-xs font-medium text-amber-700">
                        Tip: Double-click any text on the page to edit inline!
                      </p>
                      <div className="mt-4 flex flex-wrap justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => setTab("add")}
                          className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-700"
                        >
                          + Add New Section / Block
                        </button>
                      </div>
                      <div className="mt-4 flex flex-wrap justify-center gap-2 text-[11px] text-slate-500">
                        <span>Edits: {overrideCount}</span>
                        <span>· Added blocks: {design.customBlocks.length}</span>
                        <span>· Deleted: {deletedElements.length}</span>
                      </div>
                      {lastSavedAt && (
                        <p className="mt-1 text-[10px] text-slate-400">
                          Last saved by {lastSavedBy || "Admin"}
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-100 p-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-slate-900 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-300">
                            {selected.tagName}
                          </span>
                          <span className="rounded bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                            {selected.isGlobal
                              ? "Header / Footer"
                              : `Page: ${currentPath}`}
                          </span>
                        </div>
                        {selected.settingKey && (
                          <p className="mt-1.5 text-[11px] font-semibold text-emerald-700">
                            Synced with School Setting: {selected.settingKey}
                          </p>
                        )}
                        {selected.siteImageSlot && (
                          <p className="mt-1.5 text-[11px] font-semibold text-sky-700">
                            Synced Image Slot: {selected.siteImageSlot}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={resetSelectedElement}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Reset
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            deleteNativeElement(selected.key, selected.label)
                          }
                          className="rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-red-700"
                        >
                          🗑️ Delete
                        </button>
                      </div>
                    </div>

                    {/* Quick Add relative to selected element */}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setInsertPosition("before");
                          setInsertAnchorKey(selected.key);
                          setInsertAnchorLabel(selected.label || selected.tagName);
                          setTab("add");
                        }}
                        className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
                      >
                        + Add Before This
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setInsertPosition("after");
                          setInsertAnchorKey(selected.key);
                          setInsertAnchorLabel(selected.label || selected.tagName);
                          setTab("add");
                        }}
                        className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
                      >
                        + Add After This
                      </button>
                    </div>

                    {/* Image replacement */}
                    {selected.isImage ? (
                      <div className="space-y-3 rounded-xl border border-slate-200 p-3">
                        <p className="text-xs font-bold uppercase tracking-wider text-slate-700">
                          Replace Image
                        </p>
                        <div className="h-32 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={selected.imageUrl || "/images/school-logo.png"}
                            alt="Selected"
                            className="h-full w-full object-contain"
                          />
                        </div>
                        <label className="block cursor-pointer rounded-xl bg-slate-900 px-4 py-2 text-center text-xs font-bold text-white transition hover:bg-slate-800">
                          {uploadingImage
                            ? "Uploading..."
                            : "Upload New Image"}
                          <input
                            type="file"
                            accept="image/*"
                            disabled={uploadingImage}
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = "";
                              if (!file) return;
                              if (selected.siteImageSlot) {
                                void handleSlotImageUpload(
                                  selected.siteImageSlot as SiteImageKey,
                                  file,
                                );
                              } else {
                                void handleCustomImageUpload(file, "element");
                              }
                            }}
                          />
                        </label>
                      </div>
                    ) : (
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                          Text Content
                        </label>
                        <textarea
                          rows={3}
                          value={selected.text}
                          onChange={(e) => updateSelectedText(e.target.value)}
                          className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none"
                        />
                      </div>
                    )}

                    {/* Colors */}
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                          Text Color
                        </label>
                        <div className="mt-1 flex items-center gap-1.5">
                          <input
                            type="color"
                            value={selected.override.color || "#0f172a"}
                            onChange={(e) =>
                              updateSelectedOverride({ color: e.target.value })
                            }
                            className="h-8 w-10 cursor-pointer rounded border border-slate-300 bg-white p-0.5"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              updateSelectedOverride({ color: undefined })
                            }
                            className="rounded border border-slate-300 px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-50"
                          >
                            Default
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                          Background
                        </label>
                        <div className="mt-1 flex items-center gap-1.5">
                          <input
                            type="color"
                            value={
                              selected.override.backgroundColor || "#ffffff"
                            }
                            onChange={(e) =>
                              updateSelectedOverride({
                                backgroundColor: e.target.value,
                              })
                            }
                            className="h-8 w-10 cursor-pointer rounded border border-slate-300 bg-white p-0.5"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              updateSelectedOverride({
                                backgroundColor: undefined,
                              })
                            }
                            className="rounded border border-slate-300 px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-50"
                          >
                            Default
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Typography */}
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                          Font Size
                        </label>
                        <select
                          value={selected.override.fontSize || ""}
                          onChange={(e) =>
                            updateSelectedOverride({
                              fontSize: e.target.value || undefined,
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                        >
                          <option value="">Default</option>
                          {[
                            "12px",
                            "14px",
                            "16px",
                            "18px",
                            "20px",
                            "24px",
                            "30px",
                            "36px",
                            "48px",
                            "60px",
                          ].map((size) => (
                            <option key={size} value={size}>
                              {size}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                          Font Weight
                        </label>
                        <select
                          value={selected.override.fontWeight || ""}
                          onChange={(e) =>
                            updateSelectedOverride({
                              fontWeight: e.target.value || undefined,
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                        >
                          <option value="">Default</option>
                          <option value="400">Normal (400)</option>
                          <option value="500">Medium (500)</option>
                          <option value="600">Semi-Bold (600)</option>
                          <option value="700">Bold (700)</option>
                          <option value="800">Extra Bold (800)</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                        Alignment
                      </label>
                      <div className="mt-1 grid grid-cols-4 gap-1.5 text-xs">
                        {(
                          [
                            ["", "Auto"],
                            ["left", "Left"],
                            ["center", "Center"],
                            ["right", "Right"],
                          ] as const
                        ).map(([val, label]) => (
                          <button
                            key={label}
                            type="button"
                            onClick={() =>
                              updateSelectedOverride({
                                textAlign: val || undefined,
                              })
                            }
                            className={`rounded-lg border py-1.5 font-semibold transition ${
                              (selected.override.textAlign || "") === val
                                ? "border-amber-500 bg-amber-50 text-amber-900"
                                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* TAB 2: ADD & MANAGE BLOCKS / DELETED ELEMENTS */}
            {tab === "add" && (
              <div className="space-y-5">
                {/* Placement settings */}
                <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700">
                    Where to Add
                  </p>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setInsertScope("page")}
                      className={`rounded-lg border px-2.5 py-1.5 font-semibold ${
                        insertScope === "page"
                          ? "border-slate-900 bg-slate-900 text-white"
                          : "border-slate-300 bg-white text-slate-700"
                      }`}
                    >
                      This Page ({currentPath})
                    </button>
                    <button
                      type="button"
                      onClick={() => setInsertScope("global")}
                      className={`rounded-lg border px-2.5 py-1.5 font-semibold ${
                        insertScope === "global"
                          ? "border-slate-900 bg-slate-900 text-white"
                          : "border-slate-300 bg-white text-slate-700"
                      }`}
                    >
                      All Pages (Global)
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setInsertPosition("top")}
                      className={`rounded-lg border px-2.5 py-1.5 font-semibold ${
                        insertPosition === "top"
                          ? "border-emerald-600 bg-emerald-50 text-emerald-900"
                          : "border-slate-300 bg-white text-slate-700"
                      }`}
                    >
                      ↑ Top of Page
                    </button>
                    <button
                      type="button"
                      onClick={() => setInsertPosition("bottom")}
                      className={`rounded-lg border px-2.5 py-1.5 font-semibold ${
                        insertPosition === "bottom"
                          ? "border-emerald-600 bg-emerald-50 text-emerald-900"
                          : "border-slate-300 bg-white text-slate-700"
                      }`}
                    >
                      ↓ Bottom of Page
                    </button>
                    <button
                      type="button"
                      disabled={!insertAnchorKey}
                      onClick={() => setInsertPosition("before")}
                      className={`rounded-lg border px-2.5 py-1.5 font-semibold disabled:opacity-45 ${
                        insertPosition === "before"
                          ? "border-emerald-600 bg-emerald-50 text-emerald-900"
                          : "border-slate-300 bg-white text-slate-700"
                      }`}
                    >
                      Before Selected
                    </button>
                    <button
                      type="button"
                      disabled={!insertAnchorKey}
                      onClick={() => setInsertPosition("after")}
                      className={`rounded-lg border px-2.5 py-1.5 font-semibold disabled:opacity-45 ${
                        insertPosition === "after"
                          ? "border-emerald-600 bg-emerald-50 text-emerald-900"
                          : "border-slate-300 bg-white text-slate-700"
                      }`}
                    >
                      After Selected
                    </button>
                  </div>

                  {insertAnchorKey && (
                    <p className="truncate text-[10px] text-slate-500">
                      Selected anchor: <strong>{insertAnchorLabel}</strong>
                    </p>
                  )}
                </div>

                {/* Add Block Templates */}
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                    Click to Add Element / Section
                  </p>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {WEB_DESIGN_BLOCK_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.type}
                        type="button"
                        onClick={() => handleAddBlock(tpl.type)}
                        className="flex flex-col items-start rounded-xl border border-slate-200 bg-white p-2.5 text-left transition hover:border-emerald-500 hover:bg-emerald-50/40"
                      >
                        <span className="text-lg">{tpl.icon}</span>
                        <span className="mt-1 text-xs font-bold text-slate-900">
                          {tpl.label}
                        </span>
                        <span className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-slate-500">
                          {tpl.description}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Manage Added Blocks */}
                <div className="border-t border-slate-200 pt-4">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                      Added Blocks ({activePageBlocks.length})
                    </p>
                  </div>
                  {activePageBlocks.length === 0 ? (
                    <p className="mt-2 text-xs text-slate-500">
                      No custom blocks added on this page yet.
                    </p>
                  ) : (
                    <div className="mt-2 space-y-2">
                      {activePageBlocks.map((block) => (
                        <div
                          key={block.id}
                          className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 text-xs ${
                            selectedBlockId === block.id
                              ? "border-amber-500 bg-amber-50/60"
                              : "border-slate-200 bg-white"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setSelected(null);
                              setSelectedBlockId(block.id);
                              postToIframe("WD_SELECT_BLOCK", block.id);
                              setTab("element");
                            }}
                            className="min-w-0 flex-1 text-left"
                          >
                            <p className="truncate font-bold text-slate-900">
                              {block.title || block.buttonText || block.type}
                            </p>
                            <p className="text-[10px] text-slate-500">
                              {block.type} · {block.position} ·{" "}
                              {block.pagePath === "global" ? "Global" : block.pagePath}
                            </p>
                          </button>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              aria-label="Move up"
                              onClick={() => moveCustomBlock(block.id, -1)}
                              className="rounded border border-slate-300 px-1.5 py-1 text-[10px] hover:bg-slate-50"
                            >
                              ▲
                            </button>
                            <button
                              type="button"
                              aria-label="Move down"
                              onClick={() => moveCustomBlock(block.id, 1)}
                              className="rounded border border-slate-300 px-1.5 py-1 text-[10px] hover:bg-slate-50"
                            >
                              ▼
                            </button>
                            <button
                              type="button"
                              aria-label="Delete block"
                              onClick={() => deleteCustomBlock(block.id)}
                              className="rounded bg-red-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-red-700"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Deleted Website Elements (Restore List) */}
                <div className="border-t border-slate-200 pt-4">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                    Deleted Website Elements ({deletedElements.length})
                  </p>
                  {deletedElements.length === 0 ? (
                    <p className="mt-2 text-xs text-slate-500">
                      No website elements deleted. Click any element on the page
                      and press Delete to remove it.
                    </p>
                  ) : (
                    <div className="mt-2 space-y-2">
                      {deletedElements.map(([key, ov]) => {
                        const pageLabel = key.split("::")[0] || "/";
                        return (
                          <div
                            key={key}
                            className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50/50 p-2.5 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-bold text-slate-900">
                                {ov.label || key.split(">").pop() || "Element"}
                              </p>
                              <p className="text-[10px] text-slate-500">
                                Page: {pageLabel}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => restoreDeletedElement(key)}
                              className="shrink-0 rounded-lg bg-slate-900 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-slate-800"
                            >
                              Restore
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 3: GLOBAL THEME & COLORS */}
            {tab === "theme" && (
              <div className="space-y-5">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    One-Click Theme Presets
                  </p>
                  <div className="mt-2 grid grid-cols-1 gap-2">
                    {WEB_DESIGN_PRESETS.map((preset) => (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => {
                          setDesign((prev) => ({
                            ...prev,
                            theme: {
                              ...prev.theme,
                              primaryColor: preset.primaryColor,
                              accentColor: preset.accentColor,
                              backgroundColor: preset.backgroundColor,
                              textColor: preset.textColor,
                            },
                          }));
                          setDesignDirty(true);
                        }}
                        className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-left text-xs font-semibold text-slate-800 transition hover:border-amber-400 hover:bg-slate-50"
                      >
                        <span>{preset.name}</span>
                        <span className="flex items-center gap-1.5">
                          <span
                            className="h-4 w-4 rounded-full border border-slate-300"
                            style={{ backgroundColor: preset.primaryColor }}
                          />
                          <span
                            className="h-4 w-4 rounded-full border border-slate-300"
                            style={{ backgroundColor: preset.accentColor }}
                          />
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      Primary Brand
                    </label>
                    <div className="mt-1 flex items-center gap-2">
                      <input
                        type="color"
                        value={design.theme.primaryColor}
                        onChange={(e) => {
                          setDesign((prev) => ({
                            ...prev,
                            theme: {
                              ...prev.theme,
                              primaryColor: e.target.value,
                            },
                          }));
                          setDesignDirty(true);
                        }}
                        className="h-9 w-10 cursor-pointer rounded border border-slate-300 p-0.5"
                      />
                      <span className="font-mono text-xs text-slate-600">
                        {design.theme.primaryColor}
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      Accent / Gold
                    </label>
                    <div className="mt-1 flex items-center gap-2">
                      <input
                        type="color"
                        value={design.theme.accentColor}
                        onChange={(e) => {
                          setDesign((prev) => ({
                            ...prev,
                            theme: {
                              ...prev.theme,
                              accentColor: e.target.value,
                            },
                          }));
                          setDesignDirty(true);
                        }}
                        className="h-9 w-10 cursor-pointer rounded border border-slate-300 p-0.5"
                      />
                      <span className="font-mono text-xs text-slate-600">
                        {design.theme.accentColor}
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      Page Background
                    </label>
                    <div className="mt-1 flex items-center gap-2">
                      <input
                        type="color"
                        value={design.theme.backgroundColor}
                        onChange={(e) => {
                          setDesign((prev) => ({
                            ...prev,
                            theme: {
                              ...prev.theme,
                              backgroundColor: e.target.value,
                            },
                          }));
                          setDesignDirty(true);
                        }}
                        className="h-9 w-10 cursor-pointer rounded border border-slate-300 p-0.5"
                      />
                      <span className="font-mono text-xs text-slate-600">
                        {design.theme.backgroundColor}
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      Body Text
                    </label>
                    <div className="mt-1 flex items-center gap-2">
                      <input
                        type="color"
                        value={design.theme.textColor}
                        onChange={(e) => {
                          setDesign((prev) => ({
                            ...prev,
                            theme: {
                              ...prev.theme,
                              textColor: e.target.value,
                            },
                          }));
                          setDesignDirty(true);
                        }}
                        className="h-9 w-10 cursor-pointer rounded border border-slate-300 p-0.5"
                      />
                      <span className="font-mono text-xs text-slate-600">
                        {design.theme.textColor}
                      </span>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Website Font Family
                  </label>
                  <select
                    value={design.theme.fontFamily}
                    onChange={(e) => {
                      setDesign((prev) => ({
                        ...prev,
                        theme: {
                          ...prev.theme,
                          fontFamily: e.target.value as WebDesignFontKey,
                        },
                      }));
                      setDesignDirty(true);
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                  >
                    {Object.entries(WEB_DESIGN_FONTS).map(([key, font]) => (
                      <option key={key} value={key}>
                        {font.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Button &amp; Card Corners
                  </label>
                  <select
                    value={design.theme.radiusStyle}
                    onChange={(e) => {
                      setDesign((prev) => ({
                        ...prev,
                        theme: {
                          ...prev.theme,
                          radiusStyle: e.target.value as WebDesignRadiusStyle,
                        },
                      }));
                      setDesignDirty(true);
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                  >
                    <option value="default">Default (Balanced)</option>
                    <option value="sharp">Sharp Editorial</option>
                    <option value="rounded">Soft Rounded Cards</option>
                    <option value="pill">Pill Buttons</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Custom CSS (Optional)
                  </label>
                  <textarea
                    rows={4}
                    placeholder="/* e.g. header { box-shadow: none; } */"
                    value={design.theme.customCss}
                    onChange={(e) => {
                      setDesign((prev) => ({
                        ...prev,
                        theme: {
                          ...prev.theme,
                          customCss: e.target.value,
                        },
                      }));
                      setDesignDirty(true);
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900"
                  />
                </div>

                <div className="flex flex-col gap-2 border-t border-slate-200 pt-3">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleResetPage()}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Reset Edits &amp; Blocks on {currentPath}
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleResetAllDesign()}
                    className="w-full rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                  >
                    Reset Entire Web Design
                  </button>
                </div>
              </div>
            )}

            {/* TAB 4: LIVE SCHOOL DETAILS */}
            {tab === "settings" && (
              <div className="space-y-3">
                <p className="text-xs text-slate-600">
                  Changes here update the live preview immediately and save to{" "}
                  <strong>Website Settings</strong> in PostgreSQL.
                </p>

                {(
                  [
                    ["schoolName", "Full School Name"],
                    ["logoName", "Logo Name (Browser Tab Title)"],
                    ["shortName", "Short Name"],
                    ["tagline", "Tagline"],
                    ["established", "Year Established"],
                    ["affiliation", "CBSE Affiliation No."],
                    ["phone", "Phone Number"],
                    ["email", "Official Email"],
                    ["address", "Campus Address"],
                    ["youtube", "YouTube URL"],
                    ["facebook", "Facebook URL"],
                    ["instagram", "Instagram URL"],
                    ["whatsapp", "WhatsApp URL"],
                    ["magazine", "Magazine URL"],
                    ["mondayFridayHours", "Mon–Fri Hours"],
                    ["saturdayHours", "Saturday Hours"],
                    ["sundayHours", "Sunday Hours"],
                    ["admissionIntro", "Admission Banner Subtitle"],
                  ] as const
                ).map(([fieldKey, label]) => (
                  <div key={fieldKey}>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      {label}
                    </label>
                    {fieldKey === "address" || fieldKey === "admissionIntro" ? (
                      <textarea
                        rows={2}
                        value={settings[fieldKey]}
                        onChange={(e) => {
                          setSettings((prev) => ({
                            ...prev,
                            [fieldKey]: e.target.value,
                          }));
                          setSettingsDirty(true);
                        }}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
                      />
                    ) : (
                      <input
                        type="text"
                        value={settings[fieldKey]}
                        onChange={(e) => {
                          setSettings((prev) => ({
                            ...prev,
                            [fieldKey]: e.target.value,
                          }));
                          setSettingsDirty(true);
                        }}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
                      />
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* TAB 5: WEBSITE IMAGES */}
            {tab === "images" && (
              <div className="space-y-3">
                <p className="text-xs text-slate-600">
                  Upload any school photo or logo directly. Changes save to
                  the database immediately and refresh on the live preview.
                </p>

                {SITE_IMAGE_SLOTS.filter((slot) => slot.key !== "library").map(
                  (slot) => (
                  <div
                    key={slot.key}
                    className="flex items-center gap-3 rounded-xl border border-slate-200 p-2.5"
                  >
                    <div className="h-14 w-16 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={
                          siteImages[slot.key] ||
                          DEFAULT_SITE_IMAGES[slot.key]
                        }
                        alt={slot.label}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-slate-900">
                        {slot.label}
                      </p>
                      <p className="truncate text-[11px] text-slate-500">
                        {slot.description}
                      </p>
                      <label className="mt-1.5 inline-block cursor-pointer rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800">
                        {uploadingImage ? "Uploading..." : "Change Photo"}
                        <input
                          type="file"
                          accept="image/*"
                          disabled={uploadingImage}
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = "";
                            if (file) void handleSlotImageUpload(slot.key, file);
                          }}
                        />
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
