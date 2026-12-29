import type { ReactNode } from "react";
import { HeroScene3D, Reveal3D, TiltCard3D } from "@/components/motion-3d";
import { formatLongDate, formatShortDate } from "@/lib/queries";
import type { SchoolEvent } from "@/lib/queries";

export function SectionHeading({
  eyebrow,
  title,
  description,
  align = "center",
  tone = "light",
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  align?: "center" | "left";
  tone?: "light" | "dark";
}) {
  const alignment = align === "center" ? "text-center mx-auto" : "text-left";
  return (
    <div className={`max-w-3xl xl:max-w-4xl ${alignment}`}>
      {eyebrow ? (
        <p
          className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-[0.2em] ${
            tone === "dark"
              ? "bg-gold-400/15 text-gold-300 ring-1 ring-gold-400/35"
              : "bg-navy-50 text-navy-800 ring-1 ring-navy-200/80"
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              tone === "dark" ? "bg-gold-300" : "bg-gold-500"
            }`}
          />
          {eyebrow}
        </p>
      ) : null}
      <h2
        className={`mt-2 text-xl font-extrabold tracking-tight sm:mt-3 sm:text-3xl lg:text-[2.25rem] xl:text-[2.55rem] lg:leading-tight ${
          tone === "dark" ? "text-white" : "text-navy-900"
        }`}
      >
        {title}
      </h2>
      <div
        className={`mt-2.5 h-1 w-12 rounded-full bg-gradient-to-r from-gold-400 to-gold-500 sm:mt-3.5 sm:w-14 ${
          align === "center" ? "mx-auto" : ""
        }`}
      />
      {description ? (
        <p
          className={`mt-2.5 text-xs leading-relaxed sm:mt-4 sm:text-base sm:leading-7 xl:text-[1.0625rem] ${
            tone === "dark" ? "text-navy-100" : "text-slate-600"
          }`}
        >
          {description}
        </p>
      ) : null}
    </div>
  );
}

export function Section({
  id,
  children,
  className = "",
}: {
  id?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      id={id}
      className={`px-3.5 py-7 sm:px-6 sm:py-14 lg:px-8 lg:py-18 xl:px-10 xl:py-22 2xl:px-12 ${className}`}
    >
      <div className="mx-auto w-full max-w-7xl xl:max-w-[1440px] 2xl:max-w-[1600px]">
        {children}
      </div>
    </section>
  );
}

export function InfoCard({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Reveal3D>
      <TiltCard3D maxTilt={6} className="group/tilt">
        <article className="group relative flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-[0_6px_24px_rgba(6,36,38,0.06)] transition-all duration-300 hover:border-gold-300/80 hover:shadow-[0_20px_42px_rgba(6,36,38,0.12)] sm:p-6">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-navy-800 via-gold-400 to-navy-600 opacity-0 transition-opacity duration-300 group-hover:opacity-100" />

          <div className="depth-pop-sm flex h-9 w-9 items-center justify-center rounded-xl bg-navy-50 text-base shadow-xs ring-1 ring-navy-100 transition-all duration-300 group-hover:scale-105 group-hover:bg-gold-50 group-hover:ring-gold-200 sm:h-12 sm:w-12 sm:text-xl">
            {icon}
          </div>

          <h3 className="depth-pop-sm mt-2.5 text-sm font-bold leading-snug text-navy-900 sm:mt-4 sm:text-lg">
            {title}
          </h3>

          <div className="mt-1.5 text-[11px] leading-relaxed text-slate-600 sm:mt-2 sm:text-sm sm:leading-6">
            {children}
          </div>
        </article>
      </TiltCard3D>
    </Reveal3D>
  );
}

export function EventCard({ event }: { event: SchoolEvent }) {
  const upcoming = event.status.toLowerCase() === "upcoming";
  return (
    <TiltCard3D maxTilt={5} className="group/tilt">
      <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm transition-all duration-300 hover:border-gold-300 hover:shadow-2xl">
        <div className="flex items-center justify-between bg-gradient-to-r from-navy-900 to-navy-800 px-5 py-3.5 text-white">
          <span className="text-xs font-extrabold uppercase tracking-wider text-gold-300">
            {event.status}
          </span>
          <span className="text-xs font-semibold text-navy-100">
            {formatShortDate(event.eventDate)}
          </span>
        </div>
        <div className="flex flex-1 flex-col p-5">
          <h3 className="text-lg font-bold text-navy-900 transition-colors group-hover:text-navy-700">
            {event.title}
          </h3>
          <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-600">
            {event.description}
          </p>
          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs font-semibold text-slate-500">
            <span>{event.venue}</span>
            <span
              className={`rounded-full px-2.5 py-1 ${
                upcoming
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-slate-100 text-slate-600"
              }`}
            >
              {formatLongDate(event.eventDate)}
            </span>
          </div>
        </div>
      </article>
    </TiltCard3D>
  );
}

export function FeatureRow({
  icon,
  label,
  value,
}: {
  icon: string;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-3.5 rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs transition-colors hover:border-navy-200 hover:bg-navy-50/30">
      <span
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy-50 text-lg ring-1 ring-navy-100"
        aria-hidden
      >
        {icon}
      </span>
      <div>
        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
          {label}
        </p>
        <p className="mt-0.5 text-sm font-semibold text-navy-900">{value}</p>
      </div>
    </div>
  );
}

export function PageHero({
  title,
  subtitle,
  breadcrumb,
}: {
  title: string;
  subtitle?: string;
  breadcrumb: string;
}) {
  return (
    <div className="relative isolate overflow-hidden bg-gradient-to-br from-navy-900 via-navy-800 to-navy-700 px-4 py-8 text-white sm:px-6 sm:py-14 lg:px-8 xl:px-10 xl:py-18 2xl:px-12">
      <HeroScene3D variant="page" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-gold-400/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 left-1/3 h-64 w-64 rounded-full bg-navy-400/20 blur-3xl"
      />
      <div className="animate-fade-up relative mx-auto w-full max-w-7xl xl:max-w-[1440px] 2xl:max-w-[1600px]">
        <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-gold-300 ring-1 ring-white/15 backdrop-blur-sm sm:px-3.5 sm:text-[11px]">
          Home / {breadcrumb}
        </p>
        <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight sm:mt-4 sm:text-4xl lg:text-5xl xl:text-[3.25rem]">
          {title}
        </h1>
        <div className="mt-3 h-1 w-16 rounded-full bg-gradient-to-r from-gold-400 to-gold-300 sm:mt-4 sm:w-20" />
        {subtitle ? (
          <p className="mt-2.5 max-w-2xl xl:max-w-3xl text-xs leading-relaxed text-navy-100 sm:mt-4 sm:text-base sm:leading-7 xl:text-lg">
            {subtitle}
          </p>
        ) : null}
      </div>
    </div>
  );
}
