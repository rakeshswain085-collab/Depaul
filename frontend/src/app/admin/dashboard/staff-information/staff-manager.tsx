"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { compressImageForUpload } from "@/lib/client-image-compress";

const CATEGORIES = [
  "School Leadership",
  "PGT Teachers",
  "TGT Teachers",
  "PRT Teachers",
] as const;
export type StaffAdminCategory = (typeof CATEGORIES)[number];

export type StaffMember = {
  _id: string;
  name: string;
  designation: string;
  subject: string;
  category: StaffAdminCategory;
  photoId: string;
  photoUrl: string;
  published: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

const CATEGORY_HINTS: Record<
  StaffAdminCategory,
  {
    subtitle: string;
    namePlaceholder: string;
    designationPlaceholder: string;
    subjectLabel: string;
    subjectPlaceholder: string;
    emptyTitle: string;
    emptyDesc: string;
  }
> = {
  "School Leadership": {
    subtitle:
      "Principal, Vice Principal, and key leadership displayed at the top of the public Staff Information section.",
    namePlaceholder: "Full Name",
    designationPlaceholder: "e.g. Principal / Vice Principal",
    subjectLabel: "Qualification / Note (optional)",
    subjectPlaceholder: "e.g. M.A., B.Ed. · School Leadership",
    emptyTitle: "No School Leadership profile added yet",
    emptyDesc:
      "Add the Principal or leadership profile here with a circular portrait photo, name, and designation.",
  },
  "PGT Teachers": {
    subtitle:
      "Senior Secondary (Classes XI–XII) Post Graduate Teachers shown on Mandatory Disclosure and Meet Our Teachers.",
    namePlaceholder: "Full Name",
    designationPlaceholder: "e.g. PGT - Chemistry",
    subjectLabel: "Subject (optional)",
    subjectPlaceholder: "e.g. Chemistry",
    emptyTitle: "No PGT teachers added yet",
    emptyDesc: "Use the form on the left to add the first PGT teacher profile.",
  },
  "TGT Teachers": {
    subtitle:
      "Secondary & Middle wing Trained Graduate Teachers shown on Mandatory Disclosure and Meet Our Teachers.",
    namePlaceholder: "Full Name",
    designationPlaceholder: "e.g. TGT - Mathematics",
    subjectLabel: "Subject (optional)",
    subjectPlaceholder: "e.g. Mathematics",
    emptyTitle: "No TGT teachers added yet",
    emptyDesc: "Use the form on the left to add the first TGT teacher profile.",
  },
  "PRT Teachers": {
    subtitle:
      "Primary & Foundational wing teachers shown on Mandatory Disclosure and Meet Our Teachers.",
    namePlaceholder: "Full Name",
    designationPlaceholder: "e.g. PRT - English",
    subjectLabel: "Subject (optional)",
    subjectPlaceholder: "e.g. English & EVS",
    emptyTitle: "No PRT teachers added yet",
    emptyDesc: "Use the form on the left to add the first PRT teacher profile.",
  },
};

const blankForm = {
  name: "",
  designation: "",
  subject: "",
  category: "School Leadership" as StaffAdminCategory,
  photoId: "",
  published: true,
  sortOrder: 0,
};

export default function StaffManager({
  initialStaff,
  initialError = "",
}: {
  initialStaff?: StaffMember[];
  initialError?: string;
}) {
  const [staff, setStaff] = useState<StaffMember[]>(initialStaff ?? []);
  const [category, setCategory] =
    useState<StaffAdminCategory>("School Leadership");
  const [form, setForm] = useState({ ...blankForm });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState("");
  const [loading, setLoading] = useState(
    initialStaff === undefined && !initialError,
  );
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(initialError);

  const loadStaff = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/staff", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Failed to load staff.");
      setStaff(data.staff ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load staff.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialStaff !== undefined || initialError) return;
    let active = true;
    fetch("/api/staff", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Failed to load staff.");
        if (active) setStaff(data.staff ?? []);
      })
      .catch((e) => {
        if (active) {
          setError(e instanceof Error ? e.message : "Failed to load staff.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialError, initialStaff]);

  const handlePhotoFileChange = (file: File | null) => {
    if (photoPreview.startsWith("blob:")) {
      URL.revokeObjectURL(photoPreview);
    }
    setPhoto(file);
    setPhotoPreview(file ? URL.createObjectURL(file) : "");
  };

  const visibleStaff = useMemo(
    () =>
      staff
        .filter((person) => person.category === category)
        .sort(
          (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name),
        ),
    [staff, category],
  );

  const publishedLeadership = useMemo(
    () =>
      staff.filter(
        (person) => person.category === "School Leadership" && person.published,
      ),
    [staff],
  );

  function resetForm(nextCategory: StaffAdminCategory = category) {
    setEditingId(null);
    setForm({
      ...blankForm,
      category: nextCategory,
      designation:
        nextCategory === "School Leadership" ? "Principal" : "",
    });
    setPhoto(null);
    setPhotoPreview("");
    setMessage("");
    setError("");
  }

  function selectCategory(nextCategory: StaffAdminCategory) {
    setCategory(nextCategory);
    if (!editingId) {
      setForm({
        ...blankForm,
        category: nextCategory,
        designation:
          nextCategory === "School Leadership" ? "Principal" : "",
      });
      setPhoto(null);
      setPhotoPreview("");
    } else {
      setForm((old) => ({ ...old, category: nextCategory }));
    }
  }

  function editStaff(person: StaffMember) {
    setEditingId(person._id);
    setCategory(person.category);
    setForm({
      name: person.name,
      designation: person.designation,
      subject: person.subject,
      category: person.category,
      photoId: person.photoId,
      published: person.published,
      sortOrder: person.sortOrder,
    });
    setPhoto(null);
    setPhotoPreview(person.photoUrl);
    setMessage("");
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function uploadPhoto() {
    if (!photo) return form.photoId;
    const compressedPhoto = await compressImageForUpload(photo, {
      maxDimension: 1200,
      maxBytes: 1.5 * 1024 * 1024,
    });
    const data = new FormData();
    data.append("file", compressedPhoto);
    const response = await fetch("/api/staff/upload-photo", {
      method: "POST",
      body: data,
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Photo upload failed.");
    return result.photoId as string;
  }

  async function saveStaff(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    let newlyUploadedPhotoId = "";
    try {
      let photoId = form.photoId;
      if (photo) {
        photoId = await uploadPhoto();
        newlyUploadedPhotoId = photoId;
      }
      const payload = { ...form, photoId };
      const response = await fetch(
        editingId ? `/api/staff/${editingId}` : "/api/staff",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "Unable to save staff.");
      }
      const targetCategory = form.category;
      setMessage(
        editingId
          ? `${targetCategory === "School Leadership" ? "Leadership profile" : "Teacher"} updated successfully.`
          : `${targetCategory === "School Leadership" ? "Leadership profile" : "Teacher"} added successfully.`,
      );
      resetForm(targetCategory);
      await loadStaff();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save staff.");
      if (newlyUploadedPhotoId) {
        setForm((current) => ({ ...current, photoId: newlyUploadedPhotoId }));
      }
    } finally {
      setSaving(false);
    }
  }

  async function togglePublished(person: StaffMember) {
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/staff/${person._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ published: !person.published }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Unable to update publishing status.");
      }
      await loadStaff();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Update failed.");
    }
  }

  async function deleteStaff(person: StaffMember) {
    if (!window.confirm(`Delete ${person.name}? This cannot be undone.`)) {
      return;
    }
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/staff/${person._id}`, {
        method: "DELETE",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Delete failed.");
      if (editingId === person._id) resetForm(category);
      setMessage("Profile deleted.");
      await loadStaff();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Delete failed.");
    }
  }

  const hints = CATEGORY_HINTS[category];

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 md:px-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.24em] text-amber-700">
              School Administration
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight">
              Staff Information &amp; School Leadership
            </h1>
            <p className="mt-2 max-w-3xl text-sm text-slate-600">
              Manage the <strong>School Leadership (Principal)</strong>{" "}
              profile, portrait photos, and <strong>PGT, TGT &amp; PRT</strong>{" "}
              teaching faculty displayed on Mandatory Disclosure and the public
              homepage.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/mandatory-disclosure#staff-information"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              View Live Staff Section ↗
            </Link>
            <Link
              href="/#teachers"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              View Homepage Teachers ↗
            </Link>
            <Link
              href="/admin/dashboard/mandatory-disclosure"
              className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
            >
              Disclosure Counts &amp; Ratio →
            </Link>
          </div>
        </div>

        {/* Live Public Directory Summary Strip */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {CATEGORIES.map((item) => {
            const total = staff.filter((p) => p.category === item).length;
            const publishedCount = staff.filter(
              (p) => p.category === item && p.published,
            ).length;
            const active = category === item;

            return (
              <button
                key={item}
                type="button"
                onClick={() => selectCategory(item)}
                className={`rounded-2xl border p-4 text-left transition ${
                  active
                    ? "border-slate-900 bg-slate-900 text-white shadow-md"
                    : "border-slate-200 bg-white hover:border-amber-300 hover:bg-slate-50"
                }`}
              >
                <p
                  className={`text-[11px] font-bold uppercase tracking-wider ${
                    active ? "text-amber-300" : "text-amber-700"
                  }`}
                >
                  {item === "School Leadership"
                    ? "Leadership"
                    : item.replace(" Teachers", "")}
                </p>
                <p className="mt-1 text-2xl font-extrabold">
                  {String(publishedCount).padStart(2, "0")}
                  <span
                    className={`ml-1.5 text-xs font-semibold ${
                      active ? "text-slate-300" : "text-slate-500"
                    }`}
                  >
                    published
                  </span>
                </p>
                <p
                  className={`mt-1 text-xs ${
                    active ? "text-slate-300" : "text-slate-500"
                  }`}
                >
                  {total} total record{total === 1 ? "" : "s"}
                </p>
              </button>
            );
          })}
        </div>

        {publishedLeadership.length === 0 && !loading && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-sm text-amber-950">
            <span>
              <strong>Tip:</strong> No published{" "}
              <strong>School Leadership</strong> profile is saved yet. Add
              your Principal under <strong>01 · School Leadership</strong> to
              upload a photo, name, and designation shown on the public Staff
              Information directory.
            </span>
            {category !== "School Leadership" && (
              <button
                type="button"
                onClick={() => selectCategory("School Leadership")}
                className="shrink-0 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Add Principal / Leadership
              </button>
            )}
          </div>
        )}

        {(message || error) && (
          <div
            className={`rounded-xl border p-3 text-sm ${
              error
                ? "border-red-200 bg-red-50 text-red-700"
                : "border-emerald-200 bg-emerald-50 text-emerald-800"
            }`}
          >
            {error || message}
          </div>
        )}

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-semibold">Staff &amp; Leadership Categories</h2>
              <span className="text-xs text-slate-400">
                {staff.length} total
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
              {CATEGORIES.map((item, index) => {
                const count = staff.filter(
                  (person) => person.category === item,
                ).length;
                const active = category === item;
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => selectCategory(item)}
                    className={`flex items-center justify-between rounded-xl border p-3 text-left transition ${
                      active
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-200 bg-white hover:bg-slate-50"
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <span
                        className={`grid h-8 w-8 place-items-center rounded-lg text-xs font-bold ${
                          active
                            ? "bg-white/10 text-amber-300"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        0{index + 1}
                      </span>
                      <span className="text-sm font-semibold">{item}</span>
                    </span>
                    <span
                      className={`rounded-full px-2 py-1 text-xs ${
                        active
                          ? "bg-white/10 text-white"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            <form
              onSubmit={saveStaff}
              className="mt-6 border-t border-slate-100 pt-5"
            >
              <div className="mb-4 flex items-center justify-between gap-3">
                <h2 className="font-semibold">
                  {editingId
                    ? `Edit ${form.category === "School Leadership" ? "Leadership Profile" : "Teacher"}`
                    : `Add ${category}`}
                </h2>
                {editingId && (
                  <button
                    type="button"
                    onClick={() => resetForm(category)}
                    className="text-xs font-semibold text-slate-500 underline"
                  >
                    Cancel edit
                  </button>
                )}
              </div>

              <label className="mb-1 block text-sm font-medium">
                Category
              </label>
              <select
                value={form.category}
                onChange={(e) => {
                  const value = e.target.value as StaffAdminCategory;
                  setCategory(value);
                  setForm((old) => ({ ...old, category: value }));
                }}
                className="mb-4 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-slate-500"
              >
                {CATEGORIES.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>

              <label className="mb-1 block text-sm font-medium">
                Full Name *
              </label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder={hints.namePlaceholder}
                className="mb-4 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-slate-500"
              />

              <label className="mb-1 block text-sm font-medium">
                Designation *
              </label>
              <input
                required
                value={form.designation}
                onChange={(e) =>
                  setForm({ ...form, designation: e.target.value })
                }
                placeholder={hints.designationPlaceholder}
                className="mb-4 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-slate-500"
              />

              <label className="mb-1 block text-sm font-medium">
                {hints.subjectLabel}
              </label>
              <input
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
                placeholder={hints.subjectPlaceholder}
                className="mb-4 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-slate-500"
              />

              <label className="mb-1 block text-sm font-medium">
                Portrait Photo (Any size · auto-compressed)
              </label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) =>
                  handlePhotoFileChange(e.target.files?.[0] ?? null)
                }
                className="mb-3 block w-full rounded-xl border border-slate-200 px-3 py-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5"
              />

              {(photoPreview || form.photoId) && (
                <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="flex items-center gap-3">
                    {photoPreview ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={photoPreview}
                        alt="Portrait preview"
                        className="h-16 w-16 rounded-full border-2 border-white object-cover shadow"
                      />
                    ) : null}
                    <span className="text-xs text-slate-600">
                      {photo ? photo.name : "Current uploaded photo"}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPhoto(null);
                      setPhotoPreview("");
                      setForm((old) => ({ ...old, photoId: "" }));
                    }}
                    className="rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-50"
                  >
                    Remove photo
                  </button>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium">
                    Display Order
                  </label>
                  <input
                    type="number"
                    value={form.sortOrder}
                    onChange={(e) =>
                      setForm({ ...form, sortOrder: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                  />
                </div>
                <label className="flex items-center gap-2 self-end pb-3 text-sm">
                  <input
                    type="checkbox"
                    checked={form.published}
                    onChange={(e) =>
                      setForm({ ...form, published: e.target.checked })
                    }
                    className="h-4 w-4 rounded"
                  />
                  Publish on website
                </label>
              </div>

              <button
                disabled={saving}
                className="mt-5 w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {saving
                  ? "Saving..."
                  : editingId
                    ? "Save Changes"
                    : form.category === "School Leadership"
                      ? "Add Leadership Profile"
                      : "Add Teacher"}
              </button>
            </form>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">{category}</h2>
                <p className="mt-1 text-sm text-slate-500">{hints.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => void loadStaff()}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50"
              >
                Refresh
              </button>
            </div>

            {loading ? (
              <p className="py-10 text-center text-sm text-slate-500">
                Loading profiles…
              </p>
            ) : visibleStaff.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 px-5 py-12 text-center">
                <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-full bg-slate-100 text-xl">
                  ＋
                </div>
                <p className="font-medium">{hints.emptyTitle}</p>
                <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
                  {hints.emptyDesc}
                </p>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {visibleStaff.map((person) => (
                  <article
                    key={person._id}
                    className="overflow-hidden rounded-xl border border-slate-200 bg-white"
                  >
                    <div className="flex justify-center bg-gradient-to-b from-teal-100 to-slate-50 px-4 pt-5">
                      {person.photoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={person.photoUrl}
                          alt={person.name}
                          className="h-24 w-24 rounded-full border-4 border-white object-cover object-top shadow-sm"
                        />
                      ) : (
                        <div className="grid h-24 w-24 place-items-center rounded-full border-4 border-white bg-slate-100 text-2xl font-bold text-slate-500">
                          {person.name.slice(0, 1).toUpperCase()}
                        </div>
                      )}
                    </div>
                    <div className="p-4 text-center">
                      <h3 className="font-semibold">{person.name}</h3>
                      <p className="mt-1 text-xs text-slate-500">
                        {person.designation}
                        {person.subject ? ` · ${person.subject}` : ""}
                      </p>
                      <span
                        className={`mt-3 inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${
                          person.published
                            ? "bg-teal-50 text-teal-800"
                            : "bg-amber-50 text-amber-800"
                        }`}
                      >
                        {person.published ? "Published" : "Draft"}
                      </span>
                      <div className="mt-4 flex flex-wrap justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => editStaff(person)}
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void togglePublished(person)}
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50"
                        >
                          {person.published ? "Unpublish" : "Publish"}
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteStaff(person)}
                          className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
