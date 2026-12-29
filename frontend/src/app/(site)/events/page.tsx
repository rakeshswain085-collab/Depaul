
import Link from "next/link";
import { PublicEvents } from "@/components/public-events";

export const dynamic = "force-dynamic";

export default function EventsPage() {
  return (
    <main className="min-h-screen bg-[#f9fbfa]">
      {/* =========================================
          HERO SECTION — DESIGN 2.0
      ========================================== */}
      <section className="relative isolate overflow-hidden bg-gradient-to-br from-navy-900 via-navy-800 to-navy-900 text-white">
        {/* Subtle background decoration */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-28 h-80 w-80 rounded-full bg-gold-400/10 blur-3xl"
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 left-1/3 h-72 w-72 rounded-full bg-navy-400/15 blur-3xl"
        />

        <div className="relative mx-auto w-full max-w-7xl px-4 py-8 sm:px-8 sm:py-14 lg:px-10 lg:py-[72px] xl:max-w-[1440px] 2xl:max-w-[1600px] 2xl:px-12">
          <div className="max-w-3xl animate-fade-up">
            {/* Breadcrumb */}
            <nav
              aria-label="Breadcrumb"
              className="mb-3 text-[11px] font-extrabold uppercase tracking-[0.2em] text-gold-300 sm:mb-5 sm:text-sm"
            >
              <Link
                href="/"
                className="transition-colors hover:text-white"
              >
                Home
              </Link>

              <span className="mx-2 text-gold-300/60">/</span>

              <span aria-current="page">Events</span>
            </nav>

            {/* Eyebrow */}
            <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-gold-300 sm:text-sm">
              Happenings at De-Paul Senior Secondary School
            </p>

            {/* Main heading */}
            <h1 className="mt-2 text-2xl font-extrabold uppercase leading-tight tracking-tight text-white sm:mt-3 sm:text-4xl md:text-5xl">
              School Events
            </h1>

            {/* Gold underline */}
            <div
              aria-hidden="true"
              className="mt-3 h-1 w-16 rounded-full bg-gold-400 transition-all duration-500 hover:w-28 sm:mt-5 sm:w-20"
            />

            {/* Description */}
            <p className="mt-3 max-w-2xl text-xs leading-relaxed text-navy-100/90 sm:mt-5 sm:text-base sm:leading-8">
              Discover upcoming activities, celebrations, academic
              programmes and memorable moments from our school
              community.
            </p>
          </div>
        </div>
      </section>

      {/* =========================================
          EVENTS CONTENT SECTION
      ========================================== */}
      <section className="bg-[#f9fbfa]">
        <div className="mx-auto w-full max-w-7xl px-4 py-7 sm:px-8 sm:py-14 lg:px-10 lg:py-16 xl:max-w-[1440px] 2xl:max-w-[1600px] 2xl:px-12">
          {/* Section heading */}
          <div className="mb-5 animate-fade-up sm:mb-9">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-navy-600 sm:text-sm">
              Explore Our Activities
            </p>

            <h2 className="mt-1.5 text-xl font-extrabold tracking-tight text-navy-800 sm:mt-2 sm:text-3xl">
              Life at De-Paul Senior Secondary School
            </h2>

            <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-slate-600 sm:mt-2 sm:text-base sm:leading-7">
              Explore school celebrations, academic programmes,
              competitions and activities that bring our community
              together.
            </p>
          </div>

          {/* Existing events component */}
          <div className="min-w-0">
            <PublicEvents />
          </div>
        </div>
      </section>
    </main>
  );
}
