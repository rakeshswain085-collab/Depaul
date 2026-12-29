"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { SiteImage } from "@/components/site-image-provider";
import { useWebsiteSettings } from "@/components/website-settings-provider";

export default function StudentLoginPage() {
  const router = useRouter();
  const settings = useWebsiteSettings();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (typeof window !== "undefined" && window.location.search) {
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setError("");
    setLoading(true);

    try {
      const response = await fetch("/api/student/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        setError(
          data.error ||
            "Unable to sign in. Please check your Email ID / Login ID / ID Card Number and password.",
        );
        return;
      }

      router.replace(data.redirectTo || "/student/dashboard");
      router.refresh();
    } catch {
      setError("Unable to connect to the server. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#071329] px-4 py-10 text-white selection:bg-amber-400 selection:text-slate-950">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-40 -top-40 h-[420px] w-[420px] rounded-full bg-sky-500/10 blur-[100px]" />
        <div className="absolute -bottom-48 -right-32 h-[500px] w-[500px] rounded-full bg-amber-400/10 blur-[120px]" />
        <div
          className="absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              "linear-gradient(rgba(255,255,255,.25) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.25) 1px, transparent 1px)",
            backgroundSize: "44px 44px",
          }}
        />
      </div>

      <div className="relative z-10 grid w-full max-w-5xl overflow-hidden rounded-[28px] border border-white/10 bg-[#0b1930]/90 shadow-2xl shadow-black/40 backdrop-blur-xl md:grid-cols-2">
        {/* Branding panel */}
        <section className="relative flex flex-col justify-between overflow-hidden border-b border-white/10 bg-gradient-to-br from-[#10284b] via-[#0c1c35] to-[#091326] p-8 sm:p-10 md:border-b-0 md:border-r md:p-12">
          <div className="absolute -right-20 top-20 h-64 w-64 rounded-full border border-amber-300/10" />
          <div className="absolute -right-10 top-32 h-44 w-44 rounded-full border border-amber-300/10" />

          <div className="relative">
            <div className="mb-8 flex items-center gap-4">
              <SiteImage
                slot="schoolLogo"
                alt={`${settings.schoolName} crest`}
                className="h-16 w-16 shrink-0 object-contain"
              />

              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-amber-300">
                  Student Portal · V2
                </p>
                <h1 className="mt-1 text-lg font-bold tracking-wide text-white">
                  {settings.schoolName}
                </h1>
                <p className="mt-1 text-xs text-slate-400">
                  CBSE Affiliated · Est. {settings.established}
                </p>
              </div>
            </div>

            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-sky-300/20 bg-sky-400/10 px-3 py-1.5 text-xs font-medium text-sky-200">
              <span className="h-1.5 w-1.5 rounded-full bg-sky-300" />
              Student Dashboard Access
            </div>

            <h2 className="max-w-sm text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
              Your learning.
              <br />
              <span className="text-amber-300">Your progress.</span>
            </h2>

            <p className="mt-5 max-w-sm text-sm leading-7 text-slate-300">
              Sign in to view your class exam results, textbook list, school
              notices, upcoming campus events, and profile details.
            </p>
          </div>

          <div className="relative mt-10 space-y-3 rounded-2xl border border-white/10 bg-white/[0.04] p-5">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-300/10 text-amber-300">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  className="h-5 w-5"
                  stroke="currentColor"
                  strokeWidth="1.7"
                >
                  <path d="M12 14l9-5-9-5-9 5 9 5z" />
                  <path d="M12 14l6.16-3.422a12.083 12.083 0 01.665 6.479A11.952 11.952 0 0012 20.055a11.952 11.952 0 00-6.824-2.998 12.078 12.078 0 01.665-6.479L12 14z" />
                </svg>
              </div>
              <div>
                <p className="text-sm font-semibold text-white">
                  First-time login instructions
                </p>
                <p className="mt-1 text-xs leading-5 text-slate-400">
                  Use the Email ID, Student Login ID, or School ID Card Number
                  along with the temporary password generated by the school
                  admin. You will be asked to set your personal password on
                  first sign-in.
                </p>
              </div>
            </div>
          </div>

          <div className="relative mt-8 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
            <Link href="/" className="hover:text-amber-300">
              ← Back to School Website
            </Link>
            <Link href="/results" className="hover:text-amber-300">
              Quick Result Lookup →
            </Link>
          </div>
        </section>

        {/* Login panel */}
        <section className="flex items-center bg-[#0b172b] p-7 sm:p-10 md:p-12">
          <div className="mx-auto w-full max-w-md">
            <div className="mb-8">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-300">
                Student Sign In
              </p>
              <h2 className="mt-3 text-3xl font-bold tracking-tight text-white">
                Student Dashboard
              </h2>
              <p className="mt-3 text-sm leading-6 text-slate-400">
                Enter your Email ID, Login ID, or ID Card Number and password.
              </p>
            </div>

            <form method="post" onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label
                  htmlFor="student-identifier"
                  className="mb-2 block text-sm font-medium text-slate-200"
                >
                  Email ID, Login ID, or ID Card Number
                </label>

                <div className="relative">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500"
                  >
                    <rect x="3" y="5" width="18" height="14" rx="2" />
                    <path d="m4 7 8 6 8-6" />
                  </svg>

                  <input
                    id="student-identifier"
                    name="identifier"
                    type="text"
                    autoComplete="username"
                    placeholder="student@school.local, STU-..., or ID Card No."
                    value={identifier}
                    onChange={(event) => setIdentifier(event.target.value)}
                    required
                    maxLength={254}
                    disabled={loading}
                    className="h-13 w-full rounded-xl border border-slate-700 bg-[#101f35] pl-12 pr-4 text-sm text-white outline-none transition placeholder:text-slate-500 hover:border-slate-600 focus:border-amber-400 focus:ring-4 focus:ring-amber-400/10 disabled:opacity-60"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="student-password"
                  className="mb-2 block text-sm font-medium text-slate-200"
                >
                  Password / Temporary Password
                </label>

                <div className="relative">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500"
                  >
                    <rect x="4" y="11" width="16" height="10" rx="2" />
                    <path d="M8 11V7a4 4 0 1 1 8 0v4" />
                  </svg>

                  <input
                    id="student-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                    maxLength={200}
                    disabled={loading}
                    className="h-13 w-full rounded-xl border border-slate-700 bg-[#101f35] pl-12 pr-16 text-sm text-white outline-none transition placeholder:text-slate-500 hover:border-slate-600 focus:border-amber-400 focus:ring-4 focus:ring-amber-400/10 disabled:opacity-60"
                  />

                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-300 hover:bg-white/10"
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-sm text-red-200"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="flex h-13 w-full items-center justify-center rounded-xl bg-amber-400 px-5 text-sm font-extrabold uppercase tracking-wider text-slate-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? "Signing In..." : "Sign In to Student Dashboard"}
              </button>
            </form>

            <div className="mt-8 border-t border-white/10 pt-5 text-center text-xs text-slate-400">
              Forgot your temporary password? Contact your class teacher or the
              school office to reset it.
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
