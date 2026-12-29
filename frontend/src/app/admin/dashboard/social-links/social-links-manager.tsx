"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

export type SocialLinksForm = {
  phone: string;
  email: string;
  youtube: string;
  facebook: string;
  twitter: string;
  instagram: string;
  whatsapp: string;
  magazine: string;
};

const EMPTY_LINKS: SocialLinksForm = {
  phone: "",
  email: "",
  youtube: "",
  facebook: "",
  twitter: "",
  instagram: "",
  whatsapp: "",
  magazine: "",
};

const CHANNELS: Array<{
  key: "facebook" | "twitter" | "youtube" | "instagram" | "whatsapp" | "magazine";
  label: string;
  badge: string;
  badgeClass: string;
  placeholder: string;
  helper: string;
}> = [
  {
    key: "facebook",
    label: "Facebook Page URL",
    badge: "FB",
    badgeClass: "bg-blue-100 text-blue-700",
    placeholder: "https://www.facebook.com/yourschool",
    helper:
      "Shown in the Top Utility Bar icon, Homepage 'School Community' card, and Mobile App.",
  },
  {
    key: "twitter",
    label: "X (Twitter) Profile URL",
    badge: "X",
    badgeClass: "bg-slate-200 text-slate-900",
    placeholder: "https://x.com/yourschool",
    helper:
      "Shown in the Top Utility Bar icon, Homepage social row, and Mobile App.",
  },
  {
    key: "youtube",
    label: "YouTube Channel URL",
    badge: "YT",
    badgeClass: "bg-red-100 text-red-700",
    placeholder: "https://www.youtube.com/@yourschool",
    helper:
      "Shown in the Top Utility Bar icon, Homepage 'School Moments' card, Footer, Contact page, and Mobile App.",
  },
  {
    key: "instagram",
    label: "Instagram Profile URL",
    badge: "IG",
    badgeClass: "bg-pink-100 text-pink-700",
    placeholder: "https://www.instagram.com/yourschool",
    helper:
      "Shown in the Top Utility Bar icon, Homepage 'Campus Life' card, and Mobile App.",
  },
  {
    key: "whatsapp",
    label: "WhatsApp Channel / Contact URL",
    badge: "WA",
    badgeClass: "bg-emerald-100 text-emerald-700",
    placeholder: "https://wa.me/91XXXXXXXXXX or https://whatsapp.com/channel/...",
    helper:
      "Shown in the Top Utility Bar icon, Homepage 'School Updates' card, and Mobile App.",
  },
  {
    key: "magazine",
    label: "School Magazine / Publication URL",
    badge: "MAG",
    badgeClass: "bg-amber-100 text-amber-800",
    placeholder: "https://heyzine.com/flip-book/...",
    helper:
      "Shown in Top Utility Bar, Footer, and Contact Official Links.",
  },
];

const inputClass =
  "mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-100";

export default function SocialLinksManager({
  initialLinks,
  initialUpdatedAt = null,
  initialUpdatedBy = "",
}: {
  initialLinks?: SocialLinksForm;
  initialUpdatedAt?: string | null;
  initialUpdatedBy?: string;
}) {
  const [links, setLinks] = useState<SocialLinksForm>(
    initialLinks ?? EMPTY_LINKS,
  );
  const [updatedAt, setUpdatedAt] = useState<string | null>(initialUpdatedAt);
  const [updatedBy, setUpdatedBy] = useState(initialUpdatedBy);
  const [loading, setLoading] = useState(initialLinks === undefined);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (initialLinks !== undefined) return;
    let active = true;

    async function loadLinks() {
      try {
        const response = await fetch("/api/admin/social-links", {
          cache: "no-store",
        });
        const data = await response.json();
        if (!response.ok || !data.success) {
          throw new Error(data.error || "Unable to load social & top bar links.");
        }
        if (active && data.links) {
          const l = data.links as Record<string, unknown>;
          setLinks({
            phone: String(l.phone ?? ""),
            email: String(l.email ?? ""),
            youtube: String(l.youtube ?? ""),
            facebook: String(l.facebook ?? ""),
            twitter: String(l.twitter ?? ""),
            instagram: String(l.instagram ?? ""),
            whatsapp: String(l.whatsapp ?? ""),
            magazine: String(l.magazine ?? ""),
          });
          setUpdatedAt(data.updatedAt ?? null);
          setUpdatedBy(data.updatedBy ?? "");
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load social & top bar links.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadLinks();
    return () => {
      active = false;
    };
  }, [initialLinks]);

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    setSaving(true);
    setMessage("");
    setError("");

    try {
      const response = await fetch("/api/admin/social-links", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ links }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Unable to save top bar & social links.");
      }

      if (data.links) {
        const l = data.links as Record<string, unknown>;
        setLinks({
          phone: String(l.phone ?? ""),
          email: String(l.email ?? ""),
          youtube: String(l.youtube ?? ""),
          facebook: String(l.facebook ?? ""),
          twitter: String(l.twitter ?? ""),
          instagram: String(l.instagram ?? ""),
          whatsapp: String(l.whatsapp ?? ""),
          magazine: String(l.magazine ?? ""),
        });
      }
      setUpdatedAt(data.updatedAt ?? null);
      setUpdatedBy(data.updatedBy ?? "");
      setMessage(
        data.message ||
          "Top bar and social media links saved across website & mobile app.",
      );
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save top bar & social links.",
      );
    } finally {
      setSaving(false);
    }
  }

  const formattedUpdated = updatedAt
    ? new Date(updatedAt).toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : null;

  return (
    <main className="mx-auto max-w-5xl space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-700">
            Admin-Controlled Top Bar &amp; Social Media Links
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
            Social Media &amp; Top Bar Links
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600">
            Everything in the top utility bar and social icon row across the
            website and mobile app is controlled exclusively from here.
          </p>
          {formattedUpdated && (
            <p className="mt-1.5 text-xs text-slate-500">
              Last updated on {formattedUpdated}
              {updatedBy ? ` by ${updatedBy}` : ""}
            </p>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/dashboard/settings#header-logos-section"
            className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-900 transition hover:bg-amber-100"
          >
            Header Partner Logos
          </Link>
          <Link
            href="/admin/dashboard/settings#contact-links-section"
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Full Website Settings
          </Link>
          <Link
            href="/admin/dashboard"
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            ← Back to Overview
          </Link>
        </div>
      </header>

      {/* Live Header Utility Bar Preview */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-5 py-3">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Live Top Bar Preview
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#062426] px-5 py-2.5 text-xs text-white">
          <div className="flex items-center gap-2 font-semibold">
            <span className="text-[#edb862]">Call Us @</span>
            <span>{links.phone || "+91 94387 67946"}</span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {links.email && <span title={links.email}>✉</span>}
            {links.facebook && <span className="font-bold">f</span>}
            {links.twitter && <span className="font-bold">𝕏</span>}
            {links.youtube && <span className="font-bold text-red-400">▶</span>}
            {links.instagram && <span>◎</span>}
            {links.whatsapp && <span className="text-emerald-400">WA</span>}
            {links.magazine && <span className="text-[#f4d59c]">Magazine</span>}
            <span className="rounded-full bg-[#d9922b] px-3 py-0.5 font-bold text-[#062426]">
              ⬇ App
            </span>
          </div>
        </div>
      </section>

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

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 shadow-sm">
          Loading top bar &amp; social links…
        </div>
      ) : (
        <form onSubmit={handleSave} className="space-y-6">
          {/* 1. Top Bar Contact ("Call Us @") */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900">
              1. Top Bar Contact (&ldquo;Call Us @&rdquo; &amp; Email Icon)
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              You can enter one or multiple comma-separated phone numbers (e.g.{" "}
              <code>+91 8092051349, +91 7070756888</code>).
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="topbar-phone"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-700"
                >
                  Phone Number(s) *
                </label>
                <input
                  id="topbar-phone"
                  type="text"
                  required
                  maxLength={80}
                  placeholder="+91 8092051349, +91 7070756888"
                  value={links.phone}
                  onChange={(e) =>
                    setLinks((prev) => ({ ...prev, phone: e.target.value }))
                  }
                  className={inputClass}
                />
              </div>

              <div>
                <label
                  htmlFor="topbar-email"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-700"
                >
                  Official Email Icon Address *
                </label>
                <input
                  id="topbar-email"
                  type="email"
                  required
                  maxLength={254}
                  placeholder="office@yourschool.edu.in"
                  value={links.email}
                  onChange={(e) =>
                    setLinks((prev) => ({ ...prev, email: e.target.value }))
                  }
                  className={inputClass}
                />
              </div>
            </div>
          </section>

          {/* 2. Social Media & Publication URLs */}
          <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                2. Social Media &amp; Official Channel Icons
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Any channel left blank is automatically hidden from the top
                bar, homepage, footer, and mobile app.
              </p>
            </div>

            <div className="space-y-4">
              {CHANNELS.map((channel) => {
                const currentValue = links[channel.key].trim();
                return (
                  <div
                    key={channel.key}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`inline-flex rounded-lg px-2.5 py-1 text-[11px] font-extrabold tracking-wider ${channel.badgeClass}`}
                        >
                          {channel.badge}
                        </span>
                        <label
                          htmlFor={`social-${channel.key}`}
                          className="text-sm font-bold text-slate-900"
                        >
                          {channel.label}
                        </label>
                      </div>

                      <div className="flex items-center gap-2">
                        {currentValue && (
                          <>
                            <a
                              href={currentValue}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                            >
                              Test Link ↗
                            </a>
                            <button
                              type="button"
                              onClick={() =>
                                setLinks((prev) => ({
                                  ...prev,
                                  [channel.key]: "",
                                }))
                              }
                              className="rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-600 transition hover:bg-red-50"
                            >
                              Clear
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    <input
                      id={`social-${channel.key}`}
                      type="url"
                      maxLength={500}
                      placeholder={channel.placeholder}
                      value={links[channel.key]}
                      onChange={(e) =>
                        setLinks((prev) => ({
                          ...prev,
                          [channel.key]: e.target.value,
                        }))
                      }
                      className={inputClass}
                    />
                    <p className="mt-1.5 text-xs text-slate-500">
                      {channel.helper}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <p className="text-xs text-slate-500">
                Changes sync immediately to the website and the mobile app.
              </p>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-slate-900 px-6 py-3 text-sm font-bold text-white transition hover:bg-slate-800 disabled:opacity-60"
              >
                {saving ? "Saving Changes..." : "Save Top Bar & Social Links"}
              </button>
            </div>
          </section>
        </form>
      )}
    </main>
  );
}
