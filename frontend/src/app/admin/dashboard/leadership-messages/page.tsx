import { hasAdminPermission } from "@/lib/admin-permissions";
import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getCurrentAdmin } from "@/lib/auth";
import {
  leadershipMessages,
  localMessages,
  publishMessage,
} from "@/lib/leadership";
import { SiteImage } from "@/components/site-image-provider";

const route = "/admin/dashboard/leadership-messages";
async function save(data: FormData) {
  "use server";
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  try {
    await publishMessage(data, admin.id);
  } catch {
    redirect(route + "?error=1");
  }
  revalidatePath("/");
  revalidatePath(route);
  redirect(route + "?saved=" + data.get("role"));
}

export default async function Leadership({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  const hasSettings = hasAdminPermission(admin, "settings");
  const { messages, ready } = await leadershipMessages();
  const { saved, error } = await searchParams;
  const input =
    "mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal focus:ring-2 focus:ring-amber-400";
  return (
    <main className="mx-auto max-w-5xl space-y-6">
      <header>
        <h1 className="text-3xl font-bold text-slate-900">
          Leadership Messages
        </h1>
        <p className="mt-2 text-slate-600">
          Edit the chairman’s and principal’s messages on the{" "}
          <Link className="underline" href="/#messages">
            homepage
          </Link>
          . Change portraits in{" "}
          <Link className="underline" href={hasSettings ? "/admin/dashboard/settings?tab=images" : "/admin/dashboard/images"}>
            {hasSettings ? "Website Settings" : "Website Images"}
          </Link>
          .
        </p>
      </header>
      {localMessages && (
        <p className="rounded-lg bg-amber-50 p-3 text-amber-900">
          Development mode • Changes appear on this local website only.
        </p>
      )}
      {!ready && (
        <p role="alert">
          Message storage is unavailable. Check the database migration or local
          storage permissions.
        </p>
      )}
      {error && (
        <p role="alert" className="text-red-700">
          Could not save. Check all fields and try again.
        </p>
      )}
      <div className="grid gap-6 xl:grid-cols-2">
        {messages.map((m) => (
          <form
            action={save}
            key={m.role}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <input type="hidden" name="role" value={m.role} />
            <div className="flex items-center gap-4">
              <SiteImage
                slot={m.role}
                alt={m.name}
                className="h-16 w-16 rounded-full object-cover"
              />
              <h2 className="text-xl font-bold capitalize">{m.role}</h2>
            </div>
            {saved === m.role && (
              <p role="status" className="text-green-800">
                Message saved to the homepage.
              </p>
            )}
            {(["name", "designation", "heading"] as const).map((key) => (
              <label
                key={key}
                className="block text-sm font-semibold capitalize"
              >
                {key}
                <input
                  className={input}
                  name={key}
                  defaultValue={m[key]}
                  required
                  maxLength={{ name: 120, designation: 160, heading: 200 }[key]}
                />
              </label>
            ))}
            <label className="block text-sm font-semibold">
              Message
              <textarea
                name="body"
                rows={12}
                className={input}
                required
                maxLength={10000}
                defaultValue={m.body}
              />
            </label>
            <button
              disabled={!ready}
              className="rounded-lg bg-slate-900 px-5 py-3 font-semibold text-white disabled:opacity-40"
            >
              Save {m.role} message
            </button>
          </form>
        ))}
      </div>
    </main>
  );
}
