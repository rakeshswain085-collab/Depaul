"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { compressImageForUpload } from "@/lib/client-image-compress";
import {
  DEFAULT_SITE_IMAGES,
  SITE_IMAGE_SLOTS,
  type SiteImageKey,
} from "@/lib/site-images";
import {
  DEFAULT_HEADER_LOGOS,
  parseGoogleMapsCoordinates,
  type HeaderLogoItem,
  type WebsiteSettings,
} from "@/lib/website-settings-schema";

type Props = {
  initialTab?: "general" | "images";
  initialSettings: WebsiteSettings;
  initialImages?: Record<SiteImageKey, string>;
  initialUpdatedAt: string | null;
  initialUpdatedBy: string;
};

const inputClass =
  "mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-100";

const ADMIN_SITE_IMAGE_SLOTS = SITE_IMAGE_SLOTS.filter(
  (slot) => slot.key !== "library",
);

export function AdminSettingsPanel({
  initialTab = "general",
  initialSettings,
  initialImages,
  initialUpdatedAt,
  initialUpdatedBy,
}: Props) {
  const [settings, setSettings] = useState<WebsiteSettings>(initialSettings);
  const [schoolLatInput, setSchoolLatInput] = useState<string>(
    initialSettings.schoolLat !== null ? String(initialSettings.schoolLat) : "",
  );
  const [schoolLngInput, setSchoolLngInput] = useState<string>(
    initialSettings.schoolLng !== null ? String(initialSettings.schoolLng) : "",
  );
  const [schoolPlaceQuery, setSchoolPlaceQuery] = useState("");
  const [schoolLinkPaste, setSchoolLinkPaste] = useState("");
  const [searchingSchoolPlace, setSearchingSchoolPlace] = useState(false);
  const [schoolMapFocusTrigger, setSchoolMapFocusTrigger] = useState(0);
  const [updatedAt, setUpdatedAt] = useState(initialUpdatedAt);
  const [updatedBy, setUpdatedBy] = useState(initialUpdatedBy);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Website Images state
  const [images, setImages] = useState<Record<SiteImageKey, string>>(
    () => initialImages ?? DEFAULT_SITE_IMAGES,
  );
  const [imagesLoading, setImagesLoading] = useState(!initialImages);
  const [uploadingSlot, setUploadingSlot] = useState<SiteImageKey | null>(null);
  const [uploadingHeaderLogoId, setUploadingHeaderLogoId] = useState<
    string | null
  >(null);
  const [savingHeaderLogos, setSavingHeaderLogos] = useState(false);

  useEffect(() => {
    if (initialImages) return;
    const controller = new AbortController();

    async function loadImages() {
      try {
        const response = await fetch("/api/site-images", {
          cache: "no-store",
          signal: controller.signal,
        });
        const result = (await response.json()) as {
          success?: boolean;
          images?: Partial<Record<SiteImageKey, string>>;
          warning?: string;
          message?: string;
        };
        if (!response.ok || !result.success || !result.images) {
          throw new Error(result.message || "Unable to load website images.");
        }
        setImages({ ...DEFAULT_SITE_IMAGES, ...result.images });
        if (result.warning) {
          setError(result.warning);
        }
      } catch (cause) {
        if (cause instanceof Error && cause.name === "AbortError") return;
        setError(
          cause instanceof Error
            ? cause.message
            : "Unable to load website images.",
        );
      } finally {
        if (!controller.signal.aborted) setImagesLoading(false);
      }
    }

    void loadImages();
    return () => controller.abort();
  }, [initialImages]);

  useEffect(() => {
    if (initialTab === "images") {
      document
        .getElementById("website-images-section")
        ?.scrollIntoView({ behavior: "smooth" });
    }
  }, [initialTab]);

  function updateField<K extends keyof WebsiteSettings>(
    key: K,
    value: WebsiteSettings[K],
  ) {
    setSettings((current) => ({ ...current, [key]: value }));
  }

  async function handleSearchSchoolLocation() {
    if (!schoolPlaceQuery.trim()) return;
    setSearchingSchoolPlace(true);
    setError("");
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(schoolPlaceQuery.trim())}`,
      );
      const rows = await res.json();
      if (!Array.isArray(rows) || rows.length === 0) {
        setError(
          `No location matched "${schoolPlaceQuery}". Enter coordinates or paste a Google Maps link.`,
        );
        return;
      }
      const lat = Number(Number(rows[0].lat).toFixed(6));
      const lng = Number(Number(rows[0].lon).toFixed(6));
      setSchoolLatInput(String(lat));
      setSchoolLngInput(String(lng));
      updateField("schoolLat", lat);
      updateField("schoolLng", lng);
      setSchoolMapFocusTrigger((v) => v + 1);
      setMessage(
        `Pinned "${rows[0].display_name}" (${lat}, ${lng}). Click "Save Website Settings" below to publish.`,
      );
    } catch {
      setError("Location search failed. Click directly on the map.");
    } finally {
      setSearchingSchoolPlace(false);
    }
  }

  function handleUseMyGpsForSchool() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setError("Browser GPS is not available on this device.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setSchoolLatInput(String(lat));
        setSchoolLngInput(String(lng));
        updateField("schoolLat", lat);
        updateField("schoolLng", lng);
        setSchoolMapFocusTrigger((v) => v + 1);
        setMessage(
          `Captured your GPS (${lat}, ${lng}). Click "Save Website Settings" to publish.`,
        );
      },
      () => setError("Could not read your current GPS location."),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  function handleExtractSchoolLink() {
    setError("");
    const parsed = parseGoogleMapsCoordinates(schoolLinkPaste);
    if (!parsed) {
      setError(
        "Could not detect coordinates. Paste a Google Maps link or 'latitude, longitude'.",
      );
      return;
    }
    setSchoolLatInput(String(parsed.lat));
    setSchoolLngInput(String(parsed.lng));
    updateField("schoolLat", parsed.lat);
    updateField("schoolLng", parsed.lng);
    setSchoolMapFocusTrigger((v) => v + 1);
    setMessage(
      `Extracted School pin (${parsed.lat}, ${parsed.lng}). Click "Save Website Settings" to publish.`,
    );
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    const hasLat = schoolLatInput.trim().length > 0;
    const hasLng = schoolLngInput.trim().length > 0;
    if (hasLat !== hasLng) {
      setError(
        "Provide both School Latitude and Longitude, or clear both fields.",
      );
      return;
    }

    const parsedLat = hasLat ? Number(schoolLatInput) : null;
    const parsedLng = hasLng ? Number(schoolLngInput) : null;
    if (
      hasLat &&
      (!Number.isFinite(parsedLat) ||
        !Number.isFinite(parsedLng) ||
        parsedLat! < -90 ||
        parsedLat! > 90 ||
        parsedLng! < -180 ||
        parsedLng! > 180)
    ) {
      setError(
        "Enter valid School Latitude (-90 to 90) and Longitude (-180 to 180).",
      );
      return;
    }

    const payloadSettings: WebsiteSettings = {
      ...settings,
      schoolLat: parsedLat !== null ? Number(parsedLat.toFixed(6)) : null,
      schoolLng: parsedLng !== null ? Number(parsedLng.toFixed(6)) : null,
    };

    setSaving(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings: payloadSettings }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Unable to save website settings.");
      }

      setSettings(data.settings);
      setSchoolLatInput(
        data.settings.schoolLat !== null ? String(data.settings.schoolLat) : "",
      );
      setSchoolLngInput(
        data.settings.schoolLng !== null ? String(data.settings.schoolLng) : "",
      );
      setUpdatedAt(data.updatedAt ?? null);
      setUpdatedBy(data.updatedBy ?? "");
      setMessage(
        data.message || "Website settings saved and published to the website.",
      );
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to save website settings.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleReset() {
    if (
      !window.confirm(
        "Reset all website settings back to the default De-Paul Senior Secondary School values?",
      )
    ) {
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset" }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Unable to reset website settings.");
      }
      setSettings(data.settings);
      setSchoolLatInput(
        data.settings.schoolLat !== null ? String(data.settings.schoolLat) : "",
      );
      setSchoolLngInput(
        data.settings.schoolLng !== null ? String(data.settings.schoolLng) : "",
      );
      setUpdatedAt(data.updatedAt ?? null);
      setUpdatedBy(data.updatedBy ?? "");
      setMessage(data.message || "Website settings restored to defaults.");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to reset website settings.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function uploadImage(slot: SiteImageKey, file?: File) {
    if (!file) return;
    setUploadingSlot(slot);
    setError("");
    setMessage("");

    try {
      const compressedFile = await compressImageForUpload(file, {
        maxDimension: 2400,
        maxBytes: 2.5 * 1024 * 1024,
      });
      const formData = new FormData();
      formData.set("slot", slot);
      formData.set("file", compressedFile);

      const response = await fetch("/api/admin/site-images", {
        method: "POST",
        body: formData,
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(
          result.message || result.error || "Unable to update website image.",
        );
      }

      setImages((current) => ({
        ...current,
        [slot]: `${result.imageUrl}?updated=${Date.now()}`,
      }));
      const originalSize = Number(result.originalSize);
      const optimizedSize = Number(result.optimizedSize);
      setMessage(
        `${SITE_IMAGE_SLOTS.find((item) => item.key === slot)?.label} updated. ` +
          `${(originalSize / 1024).toFixed(0)} KB → ${(optimizedSize / 1024).toFixed(0)} KB.`,
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to update website image.",
      );
    } finally {
      setUploadingSlot(null);
    }
  }

  async function persistHeaderLogos(
    nextLogos: HeaderLogoItem[],
    successMsg?: string,
  ) {
    setSavingHeaderLogos(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/header-logos", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ headerLogos: nextLogos }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(
          data.error || "Unable to save header partner & initiative logos.",
        );
      }
      setSettings((current) => ({
        ...current,
        headerLogos: data.headerLogos ?? nextLogos,
      }));
      setUpdatedAt(data.updatedAt ?? null);
      setUpdatedBy(data.updatedBy ?? "");
      setMessage(
        successMsg ||
          data.message ||
          "Header partner logos saved and published.",
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save header partner & initiative logos.",
      );
    } finally {
      setSavingHeaderLogos(false);
    }
  }

  async function uploadHeaderLogo(logoId: string, file?: File) {
    if (!file) return;
    setUploadingHeaderLogoId(logoId);
    setError("");
    setMessage("");

    try {
      const formData = new FormData();
      formData.set("file", file);

      const response = await fetch("/api/admin/header-logos/upload", {
        method: "POST",
        body: formData,
      });
      const result = await response.json();
      if (!response.ok || !result.success || !result.imageUrl) {
        throw new Error(
          result.message || result.error || "Unable to upload header logo.",
        );
      }

      const uploadedUrl = `${result.imageUrl}?v=${Date.now()}`;
      const nextLogos = settings.headerLogos.map((logo) =>
        logo.id === logoId ? { ...logo, imageUrl: uploadedUrl } : logo,
      );
      setSettings((current) => ({ ...current, headerLogos: nextLogos }));

      const targetLogo = nextLogos.find((l) => l.id === logoId);
      await persistHeaderLogos(
        nextLogos,
        `Uploaded & published logo for "${targetLogo?.title || "Header Partner"}".`,
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to upload header logo.",
      );
    } finally {
      setUploadingHeaderLogoId(null);
    }
  }

  function updateHeaderLogoItem(
    logoId: string,
    patch: Partial<HeaderLogoItem>,
  ) {
    setSettings((current) => ({
      ...current,
      headerLogos: current.headerLogos.map((logo) =>
        logo.id === logoId ? { ...logo, ...patch } : logo,
      ),
    }));
  }

  function moveHeaderLogo(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= settings.headerLogos.length) return;
    const next = [...settings.headerLogos];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setSettings((current) => ({ ...current, headerLogos: next }));
  }

  function addHeaderLogoSlot() {
    if (settings.headerLogos.length >= 12) {
      setError("You can add up to 12 header partner logos.");
      return;
    }
    const id = `partner-${Date.now().toString(36)}`;
    setSettings((current) => ({
      ...current,
      headerLogos: [
        ...current.headerLogos,
        {
          id,
          title: `Partner Logo ${current.headerLogos.length + 1}`,
          imageUrl: "",
          linkUrl: "",
          enabled: true,
        },
      ],
    }));
  }

  function removeHeaderLogoSlot(logoId: string) {
    setSettings((current) => ({
      ...current,
      headerLogos: current.headerLogos.filter((logo) => logo.id !== logoId),
    }));
  }

  async function restoreDefaultHeaderLogos() {
    if (
      !window.confirm(
        "Restore the default 4 header logos (G20 India, Azadi Ka Amrit Mahotsav, Swachh Bharat, Digital CBSE)?",
      )
    ) {
      return;
    }
    await persistHeaderLogos(
      DEFAULT_HEADER_LOGOS.map((item) => ({ ...item })),
      "Restored the 4 default header partner logos.",
    );
  }

  const formattedUpdated = updatedAt
    ? new Date(updatedAt).toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : null;

  return (
    <main className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-700">
            School Configuration
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
            Website Settings
          </h1>
          <p className="mt-2 max-w-3xl text-sm text-slate-600">
            Manage school details, logo &amp; website images, contact numbers,
            office hours, admission instructions, and mobile app links from one
            page.
          </p>
          {formattedUpdated && (
            <p className="mt-1.5 text-xs text-slate-500">
              Last configuration update on {formattedUpdated}
              {updatedBy ? ` by ${updatedBy}` : ""}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/dashboard/web-design"
            className="rounded-xl bg-amber-400 px-4 py-2 text-sm font-bold text-slate-950 shadow-sm transition hover:bg-amber-300"
          >
            ✏️ Open Manual Web Design
          </Link>
          <Link
            href="/admin/dashboard"
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            ← Back to Overview
          </Link>
        </div>
      </header>

      {/* Quick Jump Navigation */}
      <nav
        aria-label="Website settings sections"
        className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm"
      >
        <a
          href="#website-images-section"
          className="rounded-xl bg-amber-100 px-3.5 py-2 text-xs font-bold text-amber-900 transition hover:bg-amber-200"
        >
          1. Logo &amp; School Images ({ADMIN_SITE_IMAGE_SLOTS.length})
        </a>
        <a
          href="#header-logos-section"
          className="rounded-xl bg-emerald-100 px-3.5 py-2 text-xs font-bold text-emerald-900 transition hover:bg-emerald-200"
        >
          2. Header Partner Logos ({settings.headerLogos.length})
        </a>
        <a
          href="#school-identity-section"
          className="rounded-xl bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-200"
        >
          3. School Identity
        </a>
        <a
          href="#contact-links-section"
          className="rounded-xl bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-200"
        >
          4. Contact &amp; Social Media Links
        </a>
        <a
          href="#office-hours-section"
          className="rounded-xl bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-200"
        >
          5. Office Hours
        </a>
        <a
          href="#admission-info-section"
          className="rounded-xl bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-200"
        >
          6. Admission Text
        </a>
        <a
          href="#app-links-section"
          className="rounded-xl bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-200"
        >
          7. Mobile App Links
        </a>
      </nav>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}
      {message && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          {message}
        </div>
      )}

      {/* 1. Website Logo & School Images */}
      <section
        id="website-images-section"
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div className="border-b border-slate-100 pb-4">
          <h2 className="text-lg font-bold text-slate-900">
            1. Website Logo, Campus Photos &amp; Featured Images
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Replace the school logo, homepage hero banner, campus photos,
            Chairman &amp; Principal portraits, and facility photos. Uploaded
            images are resized, optimized, and published immediately.
          </p>
        </div>

        {imagesLoading ? (
          <p className="py-10 text-center text-sm text-slate-500">
            Loading website images…
          </p>
        ) : (
          <div className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {ADMIN_SITE_IMAGE_SLOTS.map((slot) => (
              <article
                key={slot.key}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/50 shadow-sm"
              >
                <div className="flex h-44 items-center justify-center bg-slate-100 p-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={images[slot.key]}
                    alt={`Current ${slot.label.toLowerCase()}`}
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <div className="space-y-3 bg-white p-4">
                  <div>
                    <h3 className="font-bold text-slate-900">{slot.label}</h3>
                    <p className="mt-1 text-xs leading-5 text-slate-600">
                      {slot.description}
                    </p>
                  </div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Replace image
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploadingSlot !== null}
                      onChange={(event) => {
                        void uploadImage(
                          slot.key,
                          event.currentTarget.files?.[0],
                        );
                        event.currentTarget.value = "";
                      }}
                      className="mt-1.5 block w-full text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-slate-900 file:px-3 file:py-2 file:font-semibold file:text-white hover:file:bg-slate-800"
                    />
                  </label>
                  <p className="text-[11px] text-slate-500">
                    {uploadingSlot === slot.key
                      ? "Compressing and uploading…"
                      : "Any image format or size · auto-compressed"}
                  </p>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* 2. Header Partner & Initiative Logos */}
      <section
        id="header-logos-section"
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              2. Header Partner &amp; Initiative Logos (G20, Amrit Mahotsav,
              Swachh Bharat, CBSE)
            </h2>
            <p className="mt-1 max-w-3xl text-xs text-slate-500">
              Upload, replace, reorder, link, or toggle the official logos shown
              on the right side of the white website header bar.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={addHeaderLogoSlot}
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 transition hover:bg-slate-50"
            >
              + Add New Logo
            </button>
            <button
              type="button"
              onClick={() => void restoreDefaultHeaderLogos()}
              disabled={savingHeaderLogos}
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-60"
            >
              Restore Default 4
            </button>
            <button
              type="button"
              onClick={() => void persistHeaderLogos(settings.headerLogos)}
              disabled={savingHeaderLogos}
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-slate-800 disabled:opacity-60"
            >
              {savingHeaderLogos ? "Saving…" : "Save Header Logos"}
            </button>
          </div>
        </div>

        {/* Live White Header Strip Preview */}
        <div className="mt-5 overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-100 bg-slate-50 px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Live Website Header Right-Side Logo Preview
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3">
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={images.schoolLogo}
                alt="School crest"
                className="h-10 w-10 object-contain"
              />
              <div>
                <p className="text-xs font-extrabold uppercase text-slate-900">
                  {settings.schoolName}
                </p>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-700">
                  {settings.tagline}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              {settings.headerLogos.filter((l) => l.enabled && l.imageUrl)
                .length === 0 ? (
                <span className="text-xs italic text-slate-400">
                  No active header logos selected
                </span>
              ) : (
                settings.headerLogos
                  .filter((l) => l.enabled && l.imageUrl)
                  .map((logo) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={logo.id}
                      src={logo.imageUrl}
                      alt={logo.title}
                      title={logo.title}
                      className="h-9 w-auto max-w-[110px] object-contain"
                    />
                  ))
              )}
            </div>
          </div>
        </div>

        {settings.headerLogos.length === 0 ? (
          <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
            <p className="text-sm font-semibold text-slate-700">
              No header logos configured.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Click &ldquo;+ Add New Logo&rdquo; or &ldquo;Restore Default
              4&rdquo; to add official logos.
            </p>
          </div>
        ) : (
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {settings.headerLogos.map((logo, index) => (
              <article
                key={logo.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/60 p-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-800">
                    <input
                      type="checkbox"
                      checked={logo.enabled}
                      onChange={(e) =>
                        updateHeaderLogoItem(logo.id, {
                          enabled: e.target.checked,
                        })
                      }
                      className="h-4 w-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                    />
                    Show in Header (#{index + 1})
                  </label>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveHeaderLogo(index, -1)}
                      disabled={index === 0}
                      title="Move Left"
                      className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                    >
                      ←
                    </button>
                    <button
                      type="button"
                      onClick={() => moveHeaderLogo(index, 1)}
                      disabled={index === settings.headerLogos.length - 1}
                      title="Move Right"
                      className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                    >
                      →
                    </button>
                    <button
                      type="button"
                      onClick={() => removeHeaderLogoSlot(logo.id)}
                      title="Remove Logo"
                      className="rounded-lg border border-red-200 bg-white px-2 py-1 text-xs font-semibold text-red-600 hover:bg-red-50"
                    >
                      Remove
                    </button>
                  </div>
                </div>

                <div className="mt-3 flex h-24 items-center justify-center rounded-xl border border-slate-200 bg-white p-3">
                  {logo.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={logo.imageUrl}
                      alt={logo.title}
                      className="max-h-full max-w-full object-contain"
                    />
                  ) : (
                    <span className="text-xs text-slate-400">
                      No logo uploaded yet
                    </span>
                  )}
                </div>

                <div className="mt-3 space-y-2.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Upload / Replace Logo (PNG, JPG, WebP, SVG)
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploadingHeaderLogoId !== null}
                      onChange={(event) => {
                        void uploadHeaderLogo(
                          logo.id,
                          event.currentTarget.files?.[0],
                        );
                        event.currentTarget.value = "";
                      }}
                      className="mt-1 block w-full text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-slate-900 file:px-3 file:py-1.5 file:font-semibold file:text-white hover:file:bg-slate-800"
                    />
                  </label>
                  {uploadingHeaderLogoId === logo.id && (
                    <p className="text-[11px] font-semibold text-amber-700">
                      Uploading &amp; publishing logo…
                    </p>
                  )}

                  <div className="grid gap-2 sm:grid-cols-2">
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                        Logo Title / Alt Text
                      </label>
                      <input
                        type="text"
                        maxLength={100}
                        value={logo.title}
                        onChange={(e) =>
                          updateHeaderLogoItem(logo.id, {
                            title: e.target.value,
                          })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-amber-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                        Optional Link URL
                      </label>
                      <input
                        type="text"
                        maxLength={500}
                        placeholder="https://... (optional)"
                        value={logo.linkUrl}
                        onChange={(e) =>
                          updateHeaderLogoItem(logo.id, {
                            linkUrl: e.target.value,
                          })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-amber-500"
                      />
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <form onSubmit={handleSave} className="space-y-6">
        {/* 3. School Identity */}
        <section
          id="school-identity-section"
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <h2 className="text-lg font-bold text-slate-900">
            3. School Identity &amp; Affiliation
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Appears in the website header, footer, about page, and affiliation
            section.
          </p>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Full School Name *
              </label>
              <input
                type="text"
                required
                value={settings.schoolName}
                onChange={(e) => updateField("schoolName", e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Logo Name (Browser Tab &amp; Logo Title) *
              </label>
              <input
                type="text"
                required
                value={settings.logoName}
                onChange={(e) => updateField("logoName", e.target.value)}
                className={inputClass}
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Shown next to the logo icon in browser tabs (e.g. Admission |{" "}
                {settings.logoName || settings.schoolName}).
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Short Name *
              </label>
              <input
                type="text"
                required
                value={settings.shortName}
                onChange={(e) => updateField("shortName", e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                School Tagline
              </label>
              <input
                type="text"
                required
                value={settings.tagline}
                onChange={(e) => updateField("tagline", e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Year Established
              </label>
              <input
                type="text"
                required
                value={settings.established}
                onChange={(e) => updateField("established", e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                CBSE Affiliation Number *
              </label>
              <input
                type="text"
                required
                value={settings.affiliation}
                onChange={(e) => updateField("affiliation", e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Affiliated Board
              </label>
              <input
                type="text"
                required
                value={settings.board}
                onChange={(e) => updateField("board", e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Staff Login ID Prefix
              </label>
              <input
                type="text"
                maxLength={12}
                placeholder="e.g. SCH or leave blank"
                value={settings.staffIdPrefix}
                onChange={(e) =>
                  updateField(
                    "staffIdPrefix",
                    e.target.value
                      .toUpperCase()
                      .replace(/[^A-Z0-9._-]/g, "")
                      .slice(0, 12),
                  )
                }
                className={`${inputClass} font-mono`}
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Used when auto-generating Teacher/Admin Login IDs (e.g.{" "}
                {settings.staffIdPrefix ? `${settings.staffIdPrefix}-SUNITA-412` : "SUNITA-412"}).
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Staff Credential Email Domain (@)
              </label>
              <input
                type="text"
                maxLength={120}
                placeholder="e.g. school.local or myinstitution.edu.in"
                value={settings.staffEmailDomain}
                onChange={(e) =>
                  updateField(
                    "staffEmailDomain",
                    e.target.value
                      .replace(/^@+/, "")
                      .toLowerCase()
                      .replace(/\s+/g, ""),
                  )
                }
                className={`${inputClass} font-mono`}
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Domain appended when auto-generating Teacher/Admin emails (e.g. @
                {settings.staffEmailDomain || "school.local"}).
              </p>
            </div>
          </div>
        </section>

        {/* 3. Contact & Social */}
        <section
          id="contact-links-section"
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                4. Contact Information &amp; Social Media Links
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Used across the top bar, homepage social cards, contact page,
                footer, mobile app, and embedded Google Map.
              </p>
            </div>
            <Link
              href="/admin/dashboard/social-links"
              className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 transition hover:bg-slate-100"
            >
              Open Dedicated Social Media Manager →
            </Link>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Phone Number *
              </label>
              <input
                type="text"
                required
                value={settings.phone}
                onChange={(e) => updateField("phone", e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Official Contact Email *
              </label>
              <input
                type="email"
                required
                value={settings.email}
                onChange={(e) => updateField("email", e.target.value)}
                className={inputClass}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Campus Address *
              </label>
              <textarea
                rows={2}
                required
                value={settings.address}
                onChange={(e) => updateField("address", e.target.value)}
                className={inputClass}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Google Maps Search Query
              </label>
              <input
                type="text"
                required
                value={settings.mapQuery}
                onChange={(e) => updateField("mapQuery", e.target.value)}
                className={inputClass}
              />
            </div>

            {/* Interactive School Campus Location Map Picker */}
            <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/50 p-4 sm:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    School campus location</h3><p className="text-xs text-slate-600">Enter coordinates for the school contact page.</p>
                </div>
                {schoolLatInput.trim() && schoolLngInput.trim() && (
                  <button
                    type="button"
                    onClick={() => {
                      setSchoolLatInput("");
                      setSchoolLngInput("");
                      updateField("schoolLat", null);
                      updateField("schoolLng", null);
                    }}
                    className="rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
                  >
                    Clear Pin
                  </button>
                )}
              </div>

              <div className="grid gap-2.5 md:grid-cols-2">
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={schoolPlaceQuery}
                    onChange={(e) => setSchoolPlaceQuery(e.target.value)}
                    placeholder="Search school or area (e.g. Asika, Odisha)"
                    className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-amber-500"
                  />
                  <button
                    type="button"
                    disabled={searchingSchoolPlace}
                    onClick={handleSearchSchoolLocation}
                    className="rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    {searchingSchoolPlace ? "Searching..." : "Find on Map"}
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={schoolLinkPaste}
                    onChange={(e) => setSchoolLinkPaste(e.target.value)}
                    placeholder="Paste Google Maps link or lat, lng"
                    className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-amber-500"
                  />
                  <button
                    type="button"
                    onClick={handleExtractSchoolLink}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100"
                  >
                    Extract Pin
                  </button>
                  <button
                    type="button"
                    onClick={handleUseMyGpsForSchool}
                    className="rounded-xl border border-blue-300 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-800 hover:bg-blue-100"
                  >
                    Use My GPS
                  </button>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700">
                    School Latitude
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 19.611900"
                    value={schoolLatInput}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSchoolLatInput(val);
                      const n = Number(val);
                      updateField(
                        "schoolLat",
                        val.trim() && Number.isFinite(n) ? n : null,
                      );
                    }}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700">
                    School Longitude
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 84.660600"
                    value={schoolLngInput}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSchoolLngInput(val);
                      const n = Number(val);
                      updateField(
                        "schoolLng",
                        val.trim() && Number.isFinite(n) ? n : null,
                      );
                    }}
                    className={inputClass}
                  />
                </div>
              </div>

            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                YouTube Channel URL
              </label>
              <input
                type="url"
                value={settings.youtube}
                onChange={(e) => updateField("youtube", e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Facebook Page URL
              </label>
              <input
                type="url"
                value={settings.facebook}
                onChange={(e) => updateField("facebook", e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                X (Twitter) Profile URL
              </label>
              <input
                type="url"
                placeholder="https://x.com/yourschool"
                value={settings.twitter}
                onChange={(e) => updateField("twitter", e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Instagram Profile URL
              </label>
              <input
                type="url"
                value={settings.instagram}
                onChange={(e) => updateField("instagram", e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                WhatsApp Channel / Link URL
              </label>
              <input
                type="url"
                value={settings.whatsapp}
                onChange={(e) => updateField("whatsapp", e.target.value)}
                className={inputClass}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                School Magazine URL
              </label>
              <input
                type="url"
                value={settings.magazine}
                onChange={(e) => updateField("magazine", e.target.value)}
                className={inputClass}
              />
            </div>
          </div>
        </section>

        {/* 4. Opening Hours */}
        <section
          id="office-hours-section"
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <h2 className="text-lg font-bold text-slate-900">
            5. School Office Hours
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Monday – Friday
              </label>
              <input
                type="text"
                required
                value={settings.mondayFridayHours}
                onChange={(e) =>
                  updateField("mondayFridayHours", e.target.value)
                }
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Saturday
              </label>
              <input
                type="text"
                required
                value={settings.saturdayHours}
                onChange={(e) => updateField("saturdayHours", e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Sunday
              </label>
              <input
                type="text"
                required
                value={settings.sundayHours}
                onChange={(e) => updateField("sundayHours", e.target.value)}
                className={inputClass}
              />
            </div>
          </div>
        </section>

        {/* 5. Admission Information */}
        <section
          id="admission-info-section"
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <h2 className="text-lg font-bold text-slate-900">
            6. Admission Page Information
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Displayed on the public Admission page alongside the enquiry form.
          </p>

          <div className="mt-4 space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Admission Banner Subtitle
              </label>
              <textarea
                rows={2}
                required
                value={settings.admissionIntro}
                onChange={(e) => updateField("admissionIntro", e.target.value)}
                className={inputClass}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  Application Details
                </label>
                <textarea
                  rows={3}
                  required
                  value={settings.admissionApplication}
                  onChange={(e) =>
                    updateField("admissionApplication", e.target.value)
                  }
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  Admission Schedule
                </label>
                <textarea
                  rows={3}
                  required
                  value={settings.admissionSchedule}
                  onChange={(e) =>
                    updateField("admissionSchedule", e.target.value)
                  }
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  Required Documents
                </label>
                <textarea
                  rows={3}
                  required
                  value={settings.admissionDocuments}
                  onChange={(e) =>
                    updateField("admissionDocuments", e.target.value)
                  }
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  Admission Enquiry Text
                </label>
                <textarea
                  rows={3}
                  required
                  value={settings.admissionContact}
                  onChange={(e) =>
                    updateField("admissionContact", e.target.value)
                  }
                  className={inputClass}
                />
              </div>
            </div>
          </div>
        </section>

        {/* 6. Mobile App Links */}
        <section
          id="app-links-section"
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <h2 className="text-lg font-bold text-slate-900">
            7. Mobile App Download Settings
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                App Version Label
              </label>
              <input
                type="text"
                required
                value={settings.appVersion}
                onChange={(e) => updateField("appVersion", e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Google Play Store URL (Optional)
              </label>
              <input
                type="url"
                placeholder="https://play.google.com/store/apps/details?id=..."
                value={settings.playStoreUrl}
                onChange={(e) => updateField("playStoreUrl", e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Apple App Store URL (Optional)
              </label>
              <input
                type="url"
                placeholder="https://apps.apple.com/..."
                value={settings.appStoreUrl}
                onChange={(e) => updateField("appStoreUrl", e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                iOS TestFlight / Direct URL (Optional)
              </label>
              <input
                type="url"
                placeholder="https://testflight.apple.com/..."
                value={settings.iosDirectUrl}
                onChange={(e) => updateField("iosDirectUrl", e.target.value)}
                className={inputClass}
              />
            </div>
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleReset()}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
          >
            Reset to Defaults
          </button>

          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-slate-900 px-6 py-2.5 text-sm font-bold text-white transition hover:bg-slate-800 disabled:opacity-60"
          >
            {saving ? "Saving Settings..." : "Save Website Settings"}
          </button>
        </div>
      </form>
    </main>
  );
}
