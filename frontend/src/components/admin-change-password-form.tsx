"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ADMIN_MODULES, type AdminPermissionKey, type AdminRole } from "@/lib/admin-permissions";

type Props = {
  adminName: string;
  adminEmail: string;
  loginId: string;
  role: AdminRole;
  permissions: AdminPermissionKey[];
  mustChangePassword: boolean;
  signOutAction: () => Promise<void>;
};

export function AdminChangePasswordForm({
  adminName,
  adminEmail,
  loginId,
  role,
  permissions,
  mustChangePassword,
  signOutAction,
}: Props) {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const hasMinLength = newPassword.length >= 8;
  const hasLetterAndNumber = /[A-Za-z]/.test(newPassword) && /\d/.test(newPassword);
  const matchesConfirm = newPassword.length > 0 && newPassword === confirmPassword;
  const differsFromCurrent =
    newPassword.length > 0 && newPassword !== currentPassword;

  const assignedJobs =
    role === "superadmin"
      ? ADMIN_MODULES
      : ADMIN_MODULES.filter((mod) => permissions.includes(mod.key));

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    setError("");
    setSuccessMessage("");

    if (!hasMinLength || !hasLetterAndNumber) {
      setError(
        "New password must be at least 8 characters and include both letters and numbers.",
      );
      return;
    }

    if (!matchesConfirm) {
      setError("New password and confirm password do not match.");
      return;
    }

    if (!differsFromCurrent) {
      setError("New password must be different from your current password.");
      return;
    }

    setSaving(true);
    try {
      const response = await fetch("/api/admin/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword,
        }),
      });

      const data = await response.json();
      if (!response.ok || !data.success) {
        setError(data.error || "Unable to update password.");
        return;
      }

      setSuccessMessage(
        data.message || "Password updated! Redirecting to your dashboard...",
      );
      router.replace(data.redirectTo || "/admin/dashboard");
      router.refresh();
    } catch {
      setError("Unable to reach the server. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#071329] px-4 py-10 text-white">
      <div className="w-full max-w-xl rounded-3xl border border-white/10 bg-[#0b1930] p-7 shadow-2xl sm:p-10">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-300">
              {mustChangePassword
                ? "Security Setup Required"
                : "Account Security"}
            </p>
            <h1 className="mt-2 text-2xl font-bold text-white sm:text-3xl">
              {mustChangePassword ? "Set Your New Password" : "Change Password"}
            </h1>
            <p className="mt-2 text-sm text-slate-300">
              Signed in as{" "}
              <span className="font-semibold text-white">{adminName}</span>{" "}
              <span className="text-slate-400">
                ({loginId || adminEmail})
              </span>
            </p>
          </div>

          <form action={signOutAction}>
            <button
              type="submit"
              className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:bg-white/10 hover:text-white"
            >
              Sign out
            </button>
          </form>
        </div>

        {mustChangePassword && (
          <div className="mt-5 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-4 text-sm text-amber-100">
            <p className="font-semibold text-amber-300">
              Temporary password detected
            </p>
            <p className="mt-1 text-xs leading-5 text-amber-100/90">
              You signed in using an administrator-generated password. Please
              create your own private password below to unlock your assigned
              dashboard jobs.
            </p>
          </div>
        )}

        <div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Jobs assigned to your account ({assignedJobs.length})
          </p>
          {assignedJobs.length > 0 ? (
            <div className="mt-2.5 flex flex-wrap gap-2">
              {assignedJobs.map((job) => (
                <span
                  key={job.key}
                  className="rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2.5 py-1 text-xs font-medium text-emerald-200"
                >
                  {job.title}
                </span>
              ))}
            </div>
          ) : (
            <p className="mt-1.5 text-xs text-slate-400">
              No specific modules assigned yet. Contact the Super Admin after
              updating your password.
            </p>
          )}
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="currentPassword"
              className="mb-1.5 block text-sm font-medium text-slate-200"
            >
              {mustChangePassword
                ? "Current / Generated Temporary Password"
                : "Current Password"}
            </label>
            <div className="relative">
              <input
                id="currentPassword"
                type={showCurrent ? "text" : "password"}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                disabled={saving}
                placeholder="Enter the temporary or current password"
                className="h-12 w-full rounded-xl border border-slate-700 bg-[#101f35] px-4 pr-16 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-amber-400 focus:ring-4 focus:ring-amber-400/10"
              />
              <button
                type="button"
                onClick={() => setShowCurrent((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded px-2 py-1 text-xs font-medium text-slate-400 hover:text-white"
              >
                {showCurrent ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="newPassword"
              className="mb-1.5 block text-sm font-medium text-slate-200"
            >
              New Personal Password
            </label>
            <div className="relative">
              <input
                id="newPassword"
                type={showNew ? "text" : "password"}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                minLength={8}
                maxLength={128}
                disabled={saving}
                placeholder="Create a strong new password"
                className="h-12 w-full rounded-xl border border-slate-700 bg-[#101f35] px-4 pr-16 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-amber-400 focus:ring-4 focus:ring-amber-400/10"
              />
              <button
                type="button"
                onClick={() => setShowNew((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded px-2 py-1 text-xs font-medium text-slate-400 hover:text-white"
              >
                {showNew ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="confirmPassword"
              className="mb-1.5 block text-sm font-medium text-slate-200"
            >
              Confirm New Password
            </label>
            <input
              id="confirmPassword"
              type={showNew ? "text" : "password"}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              minLength={8}
              maxLength={128}
              disabled={saving}
              placeholder="Re-enter your new password"
              className="h-12 w-full rounded-xl border border-slate-700 bg-[#101f35] px-4 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-amber-400 focus:ring-4 focus:ring-amber-400/10"
            />
          </div>

          <ul className="space-y-1 rounded-xl border border-white/10 bg-white/[0.02] p-3.5 text-xs">
            <li className={hasMinLength ? "text-emerald-300" : "text-slate-400"}>
              {hasMinLength ? "✓" : "•"} At least 8 characters
            </li>
            <li
              className={
                hasLetterAndNumber ? "text-emerald-300" : "text-slate-400"
              }
            >
              {hasLetterAndNumber ? "✓" : "•"} Contains both letters and numbers
            </li>
            <li
              className={
                differsFromCurrent ? "text-emerald-300" : "text-slate-400"
              }
            >
              {differsFromCurrent ? "✓" : "•"} Different from your temporary
              password
            </li>
            <li className={matchesConfirm ? "text-emerald-300" : "text-slate-400"}>
              {matchesConfirm ? "✓" : "•"} Matches confirmation password
            </li>
          </ul>

          {error && (
            <div className="rounded-xl border border-red-400/25 bg-red-400/10 p-3.5 text-sm text-red-200">
              {error}
            </div>
          )}

          {successMessage && (
            <div className="rounded-xl border border-emerald-400/25 bg-emerald-400/10 p-3.5 text-sm text-emerald-200">
              {successMessage}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 rounded-xl bg-amber-400 px-5 py-3 text-sm font-bold text-slate-950 transition hover:bg-amber-300 disabled:opacity-60"
            >
              {saving
                ? "Updating Password..."
                : mustChangePassword
                  ? "Save Password & Continue to Jobs"
                  : "Update Password"}
            </button>

            {!mustChangePassword && (
              <Link
                href="/admin/dashboard"
                className="rounded-xl border border-white/15 px-4 py-3 text-sm font-semibold text-slate-200 transition hover:bg-white/10"
              >
                Back to Dashboard
              </Link>
            )}
          </div>
        </form>
      </div>
    </main>
  );
}
