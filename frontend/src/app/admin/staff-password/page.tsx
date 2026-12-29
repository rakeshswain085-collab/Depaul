import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/auth";
import { changePassword } from "./actions";

export default async function ChangePassword({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const admin = await getCurrentAdmin(true, true);
  if (!admin) redirect("/admin/login");
  if (!admin.mustChangePassword) redirect("/operations");
  const { error } = await searchParams;

  return (
    <main className="mx-auto max-w-lg space-y-5 px-6 py-12">
      <h1 className="text-2xl font-bold">Set your staff account password</h1>
      <p>Choose a new password to open your workspace.</p>
      {error && (
        <p role="alert">
          Use at least 14 characters and no more than 72 bytes. The new password must differ from your temporary password.
        </p>
      )}
      <form action={changePassword} className="grid gap-4">
        <label className="grid gap-2">
          New password
          <input className="rounded border p-2" name="password" type="password" minLength={14} maxLength={72} autoComplete="new-password" required />
        </label>
        <button className="rounded bg-slate-900 p-2 text-white" type="submit">Set password and sign in again</button>
      </form>
      <Link href="/admin/login">Return to sign in</Link>
    </main>
  );
}
