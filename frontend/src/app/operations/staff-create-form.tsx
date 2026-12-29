"use client";

import { useActionState, useState } from "react";
import { save } from "./actions";

const inputClass = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900";

export function StaffCreateForm({
  canCreateLogin,
  roles,
  managers,
}: {
  canCreateLogin: boolean;
  roles: string[];
  managers: { id: string; name: string }[];
}) {
  const [createLogin, setCreateLogin] = useState(canCreateLogin);
  const [showPassword, setShowPassword] = useState(false);
  const [feedback, submit, pending] = useActionState(async (_previous: { error: boolean; message: string } | null, data: FormData) => {
    try {
      await save(data);
      setShowPassword(false);
      return { error: false, message: data.has("create_login") ? "Staff profile and login created." : "Staff profile created." };
    } catch {
      return { error: true, message: "Could not add staff. Check the details, confirm the email is available, and try again." };
    }
  }, null);

  return (
    <form action={submit} className="my-5 max-w-2xl space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <input type="hidden" name="module" value="staff" />
      <input type="hidden" name="action" value="create" />
      <h2 className="text-lg font-bold">Add staff</h2>
      {canCreateLogin && (
        <label className="grid gap-1 text-sm font-medium">
          Account setup
          <select className={inputClass} value={createLogin ? "login" : "profile"} onChange={(event) => {
            setCreateLogin(event.target.value === "login");
            setShowPassword(false);
          }}>
            <option value="login">Profile with login</option>
            <option value="profile">Profile only</option>
          </select>
        </label>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-medium">
          Full name
          <input className={inputClass} name="name" required maxLength={150} />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          {createLogin ? "Email used to sign in" : "Email (optional)"}
          <input className={inputClass} name="email" type="email" required={createLogin} maxLength={254} autoComplete="off" />
        </label>
        {createLogin && (
          <>
            <input type="hidden" name="create_login" value="on" />
            <label className="grid gap-1 text-sm font-medium">
              Staff role
              <select className={inputClass} name="role" defaultValue="" required>
                <option value="" disabled>Choose a role</option>
                {roles.map((role) => <option key={role}>{role}</option>)}
              </select>
            </label>
            <div>
              <label className="grid gap-1 text-sm font-medium">
                Temporary password
                <input className={inputClass} name="password" type={showPassword ? "text" : "password"} minLength={14} maxLength={72} autoComplete="new-password" required />
              </label>
              <button type="button" className="mt-1 text-sm text-teal-800 underline" onClick={() => setShowPassword(!showPassword)}>
                {showPassword ? "Hide password" : "Show password"}
              </button>
            </div>
          </>
        )}
      </div>
      {createLogin && <p className="text-sm text-slate-600">Use at least 14 characters. Staff sign in with their email and change this password on first sign-in.</p>}
      <details className="rounded-lg border border-slate-200 p-3">
        <summary className="cursor-pointer text-sm font-medium">Optional profile details</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {[
            ["phone", "Mobile number", "tel"],
            ["department", "Department", "text"],
            ["designation", "Designation", "text"],
            ["joined", "Joining date", "date"],
            ["photo", "Photo reference", "text"],
          ].map(([name, label, type]) => (
            <label key={name} className="grid gap-1 text-sm">
              {label}
              <input className={inputClass} name={name} type={type} />
            </label>
          ))}
          <label className="grid gap-1 text-sm">
            Category
            <select className={inputClass} name="category">
              <option>Teaching</option>
              <option>Non-teaching</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            Reporting manager
            <select className={inputClass} name="reporting_manager">
              <option value="">Unassigned</option>
              {managers.map((manager) => <option key={manager.id} value={manager.id}>{manager.name}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="active" defaultChecked />
            Active staff profile
          </label>
          {canCreateLogin && !createLogin && (
            <label className="grid gap-1 text-sm">
              Existing account ID
              <input className={inputClass} name="account" />
            </label>
          )}
        </div>
      </details>
      {feedback && <p role={feedback.error ? "alert" : "status"} className={feedback.error ? "text-red-700" : "text-teal-800"}>{feedback.message}</p>}
      <button type="submit" disabled={pending} className="rounded-lg bg-teal-700 px-4 py-2 font-medium text-white disabled:opacity-60">
        {pending ? "Adding staff…" : createLogin ? "Create staff login" : "Create staff profile"}
      </button>
    </form>
  );
}
