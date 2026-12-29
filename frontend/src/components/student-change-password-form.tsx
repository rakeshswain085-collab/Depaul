"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { CurrentStudent } from "@/lib/student-auth";

export function StudentChangePasswordForm({
  student,
  signOutAction,
}: {
  student: CurrentStudent;
  signOutAction: () => Promise<void>;
}) {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const hasMinLength = newPassword.length >= 6;
  const hasLetterAndNumber =
    /[A-Za-z]/.test(newPassword) && /\d/.test(newPassword);
  const matchesConfirm =
    newPassword.length > 0 && newPassword === confirmPassword;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    setError("");
    setSuccessMessage("");

    if (!hasMinLength || !hasLetterAndNumber) {
      setError(
        "New password must be at least 6 characters and include both letters and numbers.",
      );
      return;
    }

    if (!matchesConfirm) {
      setError("New password and confirm password do not match.");
      return;
    }

    setSaving(true);
    try {
      const response = await fetch("/api/student/change-password", {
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
        data.message || "Password updated! Opening your dashboard...",
      );
      router.replace(data.redirectTo || "/student/dashboard");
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
              {student.mustChangePassword
                ? "First-Time Password Setup"
                : "Student Security"}
            </p>
            <h1 className="mt-2 text-2xl font-bold text-white sm:text-3xl">
              {student.mustChangePassword
                ? "Set Your New Password"
                : "Change Password"}
            </h1>
            <p className="mt-2 text-sm text-slate-300">
              Signed in as{" "}
              <span className="font-semibold text-white">{student.name}</span>{" "}
              <span className="text-slate-400">
                (Class {student.className} · {student.academicYear})
              </span>
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Email: {student.email} · Login ID: {student.loginId}
              {student.idCardNumber ? ` · ID Card: ${student.idCardNumber}` : ""}
            </p>
          </div>

          <form action={signOutAction}>
            <button
              type="submit"
              className="rounded-xl border border-white/15 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/10"
            >
              Sign Out
            </button>
          </form>
        </div>

        {student.mustChangePassword && (
          <div className="mt-5 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-4 text-xs leading-5 text-amber-100">
            You signed in using a temporary password issued by the school admin.
            Please choose your own password now to unlock your Student
            Dashboard.
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="current-password"
              className="mb-1.5 block text-sm font-medium text-slate-200"
            >
              Current / Temporary Password
            </label>
            <input
              id="current-password"
              type={showPasswords ? "text" : "password"}
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              required
              disabled={saving}
              placeholder="Enter current password"
              className="h-12 w-full rounded-xl border border-slate-700 bg-[#101f35] px-4 text-sm text-white outline-none focus:border-amber-400"
            />
          </div>

          <div>
            <label
              htmlFor="new-password"
              className="mb-1.5 block text-sm font-medium text-slate-200"
            >
              New Password
            </label>
            <input
              id="new-password"
              type={showPasswords ? "text" : "password"}
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              required
              disabled={saving}
              placeholder="Minimum 6 chars with letters & numbers"
              className="h-12 w-full rounded-xl border border-slate-700 bg-[#101f35] px-4 text-sm text-white outline-none focus:border-amber-400"
            />
          </div>

          <div>
            <label
              htmlFor="confirm-password"
              className="mb-1.5 block text-sm font-medium text-slate-200"
            >
              Confirm New Password
            </label>
            <input
              id="confirm-password"
              type={showPasswords ? "text" : "password"}
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              required
              disabled={saving}
              placeholder="Re-enter new password"
              className="h-12 w-full rounded-xl border border-slate-700 bg-[#101f35] px-4 text-sm text-white outline-none focus:border-amber-400"
            />
          </div>

          <div className="flex items-center justify-between text-xs text-slate-400">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={showPasswords}
                onChange={(event) => setShowPasswords(event.target.checked)}
                className="accent-amber-400"
              />
              Show passwords
            </label>
            <div className="flex gap-3">
              <span className={hasMinLength ? "text-emerald-300" : ""}>
                6+ chars
              </span>
              <span className={hasLetterAndNumber ? "text-emerald-300" : ""}>
                Letters + numbers
              </span>
              <span className={matchesConfirm ? "text-emerald-300" : ""}>
                Match
              </span>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
              {error}
            </div>
          )}

          {successMessage && (
            <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
              {successMessage}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 rounded-xl bg-amber-400 px-5 py-3 text-sm font-extrabold uppercase tracking-wider text-slate-950 hover:bg-amber-300 disabled:opacity-60"
            >
              {saving ? "Saving..." : "Update Password & Continue"}
            </button>

            {!student.mustChangePassword && (
              <Link
                href="/student/dashboard"
                className="rounded-xl border border-white/15 px-4 py-3 text-sm font-semibold text-slate-200 hover:bg-white/10"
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
