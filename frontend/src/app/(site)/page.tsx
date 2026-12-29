import {settings as published} from "@/lib/published";
import Link from "next/link";
import { SiteImage } from "@/components/site-image-provider";
import { LeadershipAvatar } from "@/components/leadership-avatar";
import { PublicEvents } from "@/components/public-events";
import { EnquiryForm } from "@/components/enquiry-form";
import { GalleryViewer } from "@/components/gallery-viewer";
import { LiveHomeNotices } from "@/components/live-home-notices";
import MeetOurTeachers from "@/components/meet-our-teachers";
import {
  HeroScene3D,
  MagneticFloat3D,
  ParallaxFrame3D,
  Reveal3D,
  TiltCard3D,
} from "@/components/motion-3d";
import {
  InfoCard,
  Section,
  SectionHeading,
} from "@/components/ui";
import { groupPhotos } from "@/lib/queries";
import { getGalleryPhotos } from "@/lib/gallery";
import { getWebsiteSettings } from "@/lib/website-settings";
import { buildMapsLinks } from "@/lib/website-settings-schema";
import {
  ACADEMICS,
  ACHIEVEMENTS,
  FACILITIES,
} from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [galleryPhotos, settings] = await Promise.all([
    getGalleryPhotos(),
    getWebsiteSettings(),
  ]);
  const site=await published(); const groups = groupPhotos(galleryPhotos);
  const { mapsLink, mapsEmbed } = buildMapsLinks(
    settings.mapQuery,
    settings.schoolLat,
    settings.schoolLng,
  );

  return (
    <>
      {/* ---------------- EXECUTIVE HERO ---------------- */}
      <section className="relative isolate overflow-hidden bg-navy-900">
        <SiteImage
          slot="homeHero"
          alt={`${settings.schoolName} campus`}
          fill
          priority
          className="object-cover opacity-30"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-navy-900/90 via-navy-800/80 to-navy-900/65" />
        <HeroScene3D variant="hero" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-28 -top-28 h-96 w-96 rounded-full bg-gold-400/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 left-1/4 h-72 w-72 rounded-full bg-navy-400/20 blur-3xl"
        />

        <div className="relative mx-auto grid w-full max-w-7xl items-center gap-6 px-3.5 py-7 sm:gap-10 sm:px-6 sm:py-16 lg:grid-cols-[1.35fr_0.95fr] lg:gap-14 lg:px-8 lg:py-20 xl:max-w-[1440px] xl:grid-cols-[1.35fr_0.85fr] xl:gap-16 xl:px-10 xl:py-24 2xl:max-w-[1600px] 2xl:gap-20 2xl:px-12 2xl:py-28">
          {/* Left Hero Column */}
          <div className="animate-fade-up min-w-0">
            <div className="inline-flex items-center gap-2 rounded-full border border-gold-400/40 bg-gold-400/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-gold-300 backdrop-blur-sm sm:gap-2.5 sm:px-4 sm:py-1.5 sm:text-xs sm:tracking-[0.2em]">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-gold-300 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-gold-400" />
              </span>
              CBSE Affiliated &middot; Est.{" "}
              <span data-setting-key="established">{settings.established}</span>
            </div>

            <h1
              data-setting-key="shortName"
              className="mt-3 text-2xl font-extrabold leading-[1.12] tracking-tight text-white sm:mt-5 sm:text-5xl lg:text-[3.4rem] xl:text-[3.85rem] 2xl:text-[4.25rem]"
            >
              {site.headline||settings.shortName}
            </h1>

            <p
              data-setting-key="tagline"
              className="mt-1.5 text-sm font-semibold text-gold-300 sm:mt-3 sm:text-xl xl:text-2xl"
            >
              {settings.tagline}
            </p>

            <p className="mt-2.5 max-w-2xl text-xs leading-relaxed text-navy-100 sm:mt-4 sm:text-base sm:leading-7">
              A welcoming educational institution committed to academic rigor,
              character formation, co-curricular excellence, and transparent
              communication with students and parents.
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-2 sm:mt-8 sm:gap-3">
              <Link
                href="/admission"
                className="btn-shimmer inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-gold-400 px-4 py-2 text-[11px] font-extrabold uppercase tracking-wider text-navy-900 shadow-lg transition-all duration-300 hover:-translate-y-0.5 hover:bg-gold-300 sm:min-h-12 sm:gap-2 sm:px-6 sm:py-3 sm:text-sm"
              >
                Apply for Admission
                <span aria-hidden="true">→</span>
              </Link>

              <Link
                href="#latest-notice"
                className="inline-flex min-h-10 items-center justify-center rounded-xl bg-white/10 px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-white ring-1 ring-white/25 backdrop-blur-sm transition-all duration-300 hover:-translate-y-0.5 hover:bg-white/20 sm:min-h-12 sm:px-6 sm:py-3 sm:text-sm"
              >
                Latest Notices
              </Link>

              <Link
                href="#events"
                className="inline-flex min-h-10 items-center justify-center rounded-xl border border-white/15 bg-navy-800/60 px-3.5 py-2 text-[11px] font-bold uppercase tracking-wider text-navy-100 transition hover:border-gold-400/50 hover:text-gold-300 sm:min-h-12 sm:px-5 sm:py-3 sm:text-sm"
              >
                School Events
              </Link>
            </div>

            {/* Key Metrics Strip */}
            <dl className="mt-5 grid max-w-xl xl:max-w-2xl grid-cols-3 divide-x divide-white/15 rounded-2xl border border-white/15 bg-white/5 py-2.5 text-white shadow-[0_12px_32px_rgba(0,0,0,0.25)] backdrop-blur-md sm:mt-10 sm:py-4">
              {[
                { value: "26+ Yrs", label: "Academic Legacy" },
                { value: "600+", label: "Active Students" },
                { value: "Pre-Nur–XII", label: "CBSE Curriculum" },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="px-2 text-center transition-transform duration-300 hover:-translate-y-0.5 sm:px-5"
                >
                  <dt className="text-sm font-extrabold text-gold-300 sm:text-2xl">
                    {stat.value}
                  </dt>
                  <dd className="mt-0.5 text-[9px] font-semibold uppercase tracking-wider text-navy-100 sm:mt-1 sm:text-xs">
                    {stat.label}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Right Architectural 3D Identity Card */}
          <div className="mx-auto w-full max-w-[400px] min-w-0 lg:ml-auto xl:max-w-[440px] 2xl:max-w-[470px]">
            <MagneticFloat3D>
              <TiltCard3D
                maxTilt={7}
                glareColor="rgba(217, 146, 43, 0.16)"
                className="group/tilt"
              >
                <aside className="preserve-3d w-full overflow-hidden rounded-2xl border border-white/25 bg-white shadow-[0_28px_60px_-15px_rgba(0,0,0,0.5)] sm:rounded-3xl">
                  <div className="flex items-center justify-between bg-navy-800 px-4 py-3 text-white sm:px-6 sm:py-4">
                    <div className="flex items-center gap-2 sm:gap-2.5">
                      <span className="rounded-md bg-gold-400 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-navy-900 shadow-sm sm:px-2.5 sm:py-1 sm:text-xs">
                        CBSE
                      </span>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-navy-100 sm:text-xs">
                        Affiliated Institution
                      </span>
                    </div>
                    <span className="text-[11px] font-semibold text-gold-300 sm:text-xs">
                      Est. {settings.established}
                    </span>
                  </div>

                  <div className="preserve-3d p-4 sm:p-6">
                    <div className="preserve-3d flex items-center gap-3.5 sm:gap-5">
                      <SiteImage
                        slot="schoolLogo"
                        alt={`${settings.schoolName} Logo`}
                        className="depth-pop-sm h-16 w-16 shrink-0 object-contain drop-shadow-md transition-transform duration-500 group-hover/tilt:scale-105 sm:h-24 sm:w-24"
                      />

                      <div className="depth-pop-sm min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500 sm:text-[11px]">
                          Affiliation Number
                        </p>
                        <p
                          data-setting-key="affiliation"
                          className="mt-0.5 break-all text-2xl font-black tracking-tight text-navy-900 sm:mt-1 sm:text-4xl"
                        >
                          {settings.affiliation}
                        </p>
                      </div>
                    </div>

                    <div className="my-3.5 border-t border-slate-200 sm:my-5" />

                    <h3
                      data-setting-key="schoolName"
                      className="text-base font-extrabold uppercase leading-snug tracking-tight text-navy-900 sm:text-lg"
                    >
                      {settings.schoolName}
                    </h3>

                    <p
                      data-setting-key="address"
                      className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600 sm:mt-1.5 sm:text-sm"
                    >
                      {settings.address}
                    </p>

                    <Link
                      href="/affiliation"
                      className="btn-shimmer mt-3.5 flex min-h-10 w-full items-center justify-between rounded-xl bg-navy-800 px-3.5 py-2.5 text-[11px] font-bold uppercase tracking-wider text-white transition hover:bg-navy-900 sm:mt-5 sm:min-h-11 sm:px-4 sm:py-3 sm:text-sm"
                    >
                      <span>View Affiliation &amp; Credentials</span>
                      <span aria-hidden="true">→</span>
                    </Link>
                  </div>
                </aside>
              </TiltCard3D>
            </MagneticFloat3D>
          </div>
        </div>
      </section>

      {/* ---------------- MOBILE PARTNER LOGOS STRIP ---------------- */}
      {(settings.headerLogos ?? []).some((logo) => logo.enabled && logo.imageUrl) && (
        <div className="border-b border-slate-200 bg-slate-50 px-3.5 py-2 md:hidden">
          <div className="flex items-center justify-center gap-4 overflow-x-auto">
            {(settings.headerLogos ?? [])
              .filter((logo) => logo.enabled && logo.imageUrl)
              .map((logo) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={logo.id}
                  src={logo.imageUrl}
                  alt={logo.title}
                  title={logo.title}
                  className="h-9 w-auto max-w-[96px] shrink-0 object-contain"
                />
              ))}
          </div>
        </div>
      )}

      {/* ---------------- QUICK ACCESS PORTAL STRIP ---------------- */}
      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto grid w-full max-w-7xl grid-cols-2 divide-x divide-y divide-slate-200/80 sm:grid-cols-4 sm:divide-y-0 lg:px-8 xl:max-w-[1440px] xl:px-10 2xl:max-w-[1600px] 2xl:px-12">
          {[
            {
              href: "#latest-notice",
              icon: "📢",
              title: "School Notices",
              sub: "Circulars & announcements",
            },
            {
              href: "/admission",
              icon: "📝",
              title: "Admissions",
              sub: "Enquiry & registration",
            },
            {
              href: "/mandatory-disclosure",
              icon: "📋",
              title: "Disclosure & Results",
              sub: "CBSE records & marks",
            },
            {
              href: "#events",
              icon: "📅",
              title: "Events Calendar",
              sub: "Campus happenings",
            },
          ].map((item) => (
            <Link
              key={item.title}
              href={item.href}
              className="group flex items-center gap-2.5 px-3 py-3 transition-all duration-300 hover:bg-navy-50/70 sm:gap-3.5 sm:px-6 sm:py-5 xl:px-7 xl:py-6"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-navy-50 text-base ring-1 ring-navy-100 transition-all duration-300 group-hover:scale-110 group-hover:-rotate-6 group-hover:bg-gold-50 group-hover:ring-gold-200 sm:h-10 sm:w-10 sm:text-lg xl:h-11 xl:w-11 xl:text-xl">
                {item.icon}
              </span>
              <div className="min-w-0">
                <p className="truncate text-[11px] font-bold text-navy-900 sm:text-sm xl:text-[15px]">
                  {item.title}
                </p>
                <p className="truncate text-[10px] text-slate-500 sm:text-[11px] xl:text-xs">{item.sub}</p>
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* ---------------- LIVE NOTICES ---------------- */}
      <LiveHomeNotices />

      {/* ---------------- ABOUT (EDITORIAL 2-COLUMN LAYOUT) ---------------- */}
      <Section id="about" className="bg-white">
        <div className="grid gap-6 sm:gap-10 lg:grid-cols-12 lg:items-center lg:gap-12 xl:gap-16">
          {/* CAMPUS PHOTOGRAPH 3D FRAME — LEFT */}
          <Reveal3D direction="left" className="relative min-w-0 lg:col-span-6">
            <ParallaxFrame3D>
              <div className="preserve-3d relative h-48 overflow-hidden rounded-2xl border border-slate-200 shadow-2xl sm:h-80 sm:rounded-3xl lg:h-[440px] xl:h-[480px] 2xl:h-[520px]">
                <SiteImage
                  slot="homeCampus"
                  alt={`${settings.schoolName} campus`}
                  fill
                  className="object-cover transition-transform duration-700 hover:scale-[1.03]"
                />

                <div className="depth-pop absolute right-3 top-3 rounded-xl bg-gold-400 px-3 py-1.5 text-center shadow-xl ring-1 ring-white/40 sm:right-4 sm:top-4 sm:rounded-2xl sm:px-4 sm:py-2">
                  <p className="text-[9px] font-bold uppercase tracking-widest text-navy-900 sm:text-[10px]">
                    Established
                  </p>
                  <p
                    data-setting-key="established"
                    className="text-base font-black text-navy-900 sm:text-xl"
                  >
                    {settings.established}
                  </p>
                </div>
              </div>
            </ParallaxFrame3D>
          </Reveal3D>

          {/* TEXT AND STRUCTURED FACTS — RIGHT */}
          <Reveal3D direction="right" className="min-w-0 lg:col-span-6">
            <SectionHeading
              eyebrow="About Our Institution"
              title="Shaping Confident, Value-Driven Learners"
              align="left"
              description={`${settings.schoolName} fosters curiosity, discipline, and balanced growth across academics, leadership, sports, and community values.`}
            />

            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:mt-6 sm:gap-3">
              {[
                {
                  label: "Campus Address",
                  value: settings.address,
                  key: "address",
                },
                {
                  label: "Affiliated Board",
                  value: settings.board,
                  key: "board",
                },
                {
                  label: "CBSE Affiliation No.",
                  value: settings.affiliation,
                  key: "affiliation",
                },
                {
                  label: "Grade Levels",
                  value: "Pre-Nursery to Class XII",
                  key: "",
                },
              ].map((fact) => (
                <div
                  key={fact.label}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/75 p-3 transition-colors hover:border-gold-300 sm:rounded-2xl sm:p-4"
                >
                  <p className="text-[9px] font-bold uppercase tracking-widest text-gold-600 sm:text-[10px]">
                    {fact.label}
                  </p>
                  <p
                    data-setting-key={fact.key || undefined}
                    className="mt-1 line-clamp-2 break-words text-xs font-bold text-navy-900 sm:line-clamp-none sm:text-sm"
                  >
                    {fact.value}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-5 flex flex-wrap gap-2.5 sm:mt-7 sm:gap-3">
              <Link
                href="/about"
                className="inline-flex items-center gap-2 rounded-xl bg-navy-800 px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-white shadow-sm transition hover:bg-navy-900 sm:px-6 sm:py-3 sm:text-sm"
              >
                Explore Our Story
                <span aria-hidden="true">→</span>
              </Link>
              <Link
                href="/mandatory-disclosure"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-navy-900 transition hover:border-navy-300 hover:bg-navy-50 sm:px-5 sm:py-3 sm:text-sm"
              >
                Mandatory Disclosure
              </Link>
            </div>
          </Reveal3D>
        </div>
      </Section>

      {/* ---------------- LEADERSHIP MESSAGES ---------------- */}
      <Section id="messages" className="bg-navy-50/50">
        <div>
          <SectionHeading
            eyebrow="Leadership"
            title="Messages from Our Leaders"
            description="Words of vision and encouragement guiding our students and educators."
          />

          <div className="-mx-3.5 mt-6 flex snap-x snap-mandatory gap-3.5 overflow-x-auto overscroll-x-contain px-3.5 pb-2 md:mx-0 md:mt-10 md:grid md:grid-cols-2 md:gap-6 md:overflow-visible md:px-0 md:pb-0 xl:gap-8">
            {[
              {
                role: "chairman" as const,
                name: settings.chairmanName,
                designation: settings.chairmanDesignation,
                heading: settings.chairmanHeading,
                body: settings.chairmanBody,
                nameKey: "chairmanName",
                designationKey: "chairmanDesignation",
                headingKey: "chairmanHeading",
                bodyKey: "chairmanBody",
              },
              {
                role: "principal" as const,
                name: settings.principalName,
                designation: settings.principalDesignation,
                heading: settings.principalHeading,
                body: settings.principalBody,
                nameKey: "principalName",
                designationKey: "principalDesignation",
                headingKey: "principalHeading",
                bodyKey: "principalBody",
              },
            ].map((leader, idx) => (
              <Reveal3D
                key={leader.role}
                delay={idx * 0.1}
                className="w-[86%] shrink-0 snap-start md:w-auto"
              >
                <TiltCard3D maxTilt={5} className="group/tilt h-full">
                  <article className="preserve-3d flex h-full flex-col overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-[0_10px_32px_rgba(6,36,38,0.08)] transition-all duration-300 hover:border-gold-300 hover:shadow-[0_22px_46px_rgba(6,36,38,0.14)] sm:rounded-3xl">
                    <div className="preserve-3d flex items-center gap-3.5 bg-gradient-to-r from-navy-900 to-navy-800 px-4 py-3.5 text-white sm:gap-4 sm:px-6 sm:py-5 xl:px-8 xl:py-6">
                      <div className="depth-pop-sm">
                        <LeadershipAvatar slot={leader.role} name={leader.name} />
                      </div>
                      <div className="min-w-0">
                        <p
                          data-setting-key={leader.nameKey}
                          className="truncate font-serif text-base font-bold text-white sm:text-xl"
                        >
                          {leader.name}
                        </p>
                        <p
                          data-setting-key={leader.designationKey}
                          className="mt-0.5 text-[11px] font-bold uppercase tracking-wider text-gold-300 sm:text-xs"
                        >
                          {leader.designation}
                        </p>
                      </div>
                    </div>

                    <div className="flex-1 p-4 sm:p-6 xl:p-8">
                      <h3
                        data-setting-key={leader.headingKey}
                        className="font-serif text-base font-bold leading-snug text-navy-900 sm:text-lg xl:text-xl"
                      >
                        {leader.heading}
                      </h3>
                      <p
                        data-setting-key={leader.bodyKey}
                        className="mt-2.5 line-clamp-4 border-l-4 border-gold-400 pl-3 text-xs leading-5 text-slate-600 sm:mt-3 sm:line-clamp-5 sm:pl-4 sm:text-sm sm:leading-6 xl:text-[15px] xl:leading-7"
                      >
                        {leader.body}
                      </p>
                    </div>
                  </article>
                </TiltCard3D>
              </Reveal3D>
            ))}
          </div>
        </div>
      </Section>

      {/* ---------------- MEET OUR TEACHERS ---------------- */}
      <MeetOurTeachers />

      {/* ---------------- ACADEMIC PROGRAMMES ---------------- */}
      <Section id="academics" className="bg-slate-50/80">
        <SectionHeading
          eyebrow="Academics"
          title="Academic Programmes"
          description="Structured learning pathways from the foundational years to senior secondary education."
        />

        <div className="-mx-3.5 mt-6 flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain px-3.5 pb-2 md:mx-0 md:mt-10 md:grid md:grid-cols-3 md:gap-5 md:overflow-visible md:px-0 md:pb-0">
          {ACADEMICS.map((item, idx) => (
            <Reveal3D
              key={item.title}
              delay={idx * 0.08}
              className="w-[78%] shrink-0 snap-start md:w-auto"
            >
              <TiltCard3D maxTilt={6} className="group/tilt h-full">
                <article className="preserve-3d group relative flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-all duration-300 hover:border-gold-300 hover:shadow-2xl sm:rounded-3xl sm:p-6">
                  <div className="flex items-center justify-between">
                    <span className="depth-pop-sm flex h-10 w-10 items-center justify-center rounded-xl bg-navy-50 text-xl shadow-xs ring-1 ring-navy-100 transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3 sm:h-12 sm:w-12 sm:rounded-2xl sm:text-2xl">
                      {item.icon}
                    </span>
                    <span className="depth-pop-sm text-xl font-black text-slate-200 transition-colors group-hover:text-gold-400 sm:text-2xl">
                      0{idx + 1}
                    </span>
                  </div>
                  <h3 className="mt-3.5 text-base font-extrabold text-navy-900 sm:mt-5 sm:text-lg">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 flex-1 text-xs leading-relaxed text-slate-600 sm:mt-2 sm:text-sm">
                    {item.description}
                  </p>
                </article>
              </TiltCard3D>
            </Reveal3D>
          ))}
        </div>

        <div className="mt-5 flex justify-center sm:mt-8">
          <Link
            href="/academics"
            className="btn-shimmer inline-flex items-center gap-2 rounded-xl bg-navy-800 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-navy-900 sm:px-6 sm:py-3 sm:text-sm"
          >
            Explore Academics <span aria-hidden="true">→</span>
          </Link>
        </div>
      </Section>

      {/* ---------------- CAMPUS FACILITIES ---------------- */}
      <Section id="facilities" className="relative overflow-hidden bg-navy-900">
        <HeroScene3D variant="page" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-gold-400/10 blur-3xl"
        />
        <div className="relative">
          <SectionHeading
            eyebrow="Campus Infrastructure"
            title="School Facilities"
            tone="dark"
            description="Purpose-built learning spaces, laboratories, library, and student-friendly facilities."
          />

          <div className="mt-6 grid grid-cols-2 gap-2.5 sm:mt-10 sm:gap-4 lg:grid-cols-3 lg:gap-5">
            {FACILITIES.map((item, idx) => (
              <Reveal3D key={item.title} delay={(idx % 3) * 0.07}>
                <TiltCard3D
                  maxTilt={6}
                  glareColor="rgba(237, 184, 98, 0.22)"
                  className="group/tilt h-full"
                >
                  <article className="preserve-3d group h-full rounded-2xl bg-white/5 p-3.5 ring-1 ring-white/15 backdrop-blur-sm transition-all duration-300 hover:bg-white/10 hover:ring-gold-400/55 sm:p-6">
                    <div className="depth-pop-sm flex h-9 w-9 items-center justify-center rounded-xl bg-gold-400/15 text-base ring-1 ring-gold-400/35 transition-transform duration-300 group-hover:scale-110 sm:h-11 sm:w-11 sm:text-xl">
                      {item.icon}
                    </div>

                    <h3 className="mt-2.5 text-xs font-bold leading-snug text-white sm:mt-4 sm:text-lg">
                      {item.title}
                    </h3>

                    <p className="mt-1 line-clamp-3 text-[11px] leading-4 text-navy-100 sm:mt-2 sm:line-clamp-none sm:text-sm sm:leading-6">
                      {item.description}
                    </p>
                  </article>
                </TiltCard3D>
              </Reveal3D>
            ))}
          </div>

          <div className="mt-6 flex justify-center sm:mt-8">
            <Link
              href="/facilities/photos"
              className="inline-flex items-center gap-2 rounded-xl bg-gold-400 px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider text-navy-900 transition hover:bg-gold-300 sm:px-6 sm:py-3 sm:text-sm"
            >
              View Campus Photos <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
      </Section>

      {/* ---------------- EVENTS ---------------- */}
      <Section id="events" className="bg-white">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
          <SectionHeading
            eyebrow="Happenings"
            title="School Events"
            align="left"
            description="Discover upcoming activities, celebrations, and memorable moments from our school."
          />
          <Link
            href="/events"
            className="inline-flex w-fit shrink-0 items-center gap-2 rounded-xl border border-navy-800 px-4 py-2 text-xs font-bold uppercase tracking-wider text-navy-800 transition hover:bg-navy-800 hover:text-white sm:px-5 sm:py-2.5"
          >
            All Events <span aria-hidden="true">→</span>
          </Link>
        </div>

        <div className="mt-5 sm:mt-8">
          <PublicEvents limit={4} />
        </div>
      </Section>

      {/* ---------------- GALLERY ---------------- */}
      <Section id="gallery" className="bg-slate-50/80">
        <SectionHeading
          eyebrow="Memories"
          title="School Gallery"
          align="left"
          description="Click a gallery folder to view its photos. Use Next and Previous to browse."
        />
        <div className="mt-5 sm:mt-10">
          <GalleryViewer groups={groups} />
        </div>
        <div className="mt-5 text-center sm:mt-8">
          <Link
            href="/gallery"
            className="inline-flex items-center gap-2 rounded-xl border border-navy-800 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-navy-800 transition-all duration-300 hover:bg-navy-800 hover:text-white sm:px-6 sm:py-3 sm:text-sm"
          >
            Open Full Gallery <span aria-hidden="true">→</span>
          </Link>
        </div>
      </Section>

      {/* ---------------- ACHIEVEMENTS ---------------- */}
      <Section id="achievements" className="bg-white">
        <SectionHeading
          eyebrow="Student Excellence"
          title="Achievements & Activities"
          description="Our students excel in academics, sports, culture, and innovation."
        />

        <div className="mt-6 grid grid-cols-2 gap-2.5 sm:mt-10 sm:gap-4 lg:grid-cols-4">
          {ACHIEVEMENTS.map((item) => (
            <InfoCard key={item.title} icon={item.icon} title={item.title}>
              {item.description}
            </InfoCard>
          ))}
        </div>
      </Section>

      {/* ---------------- ADMISSION ---------------- */}
      <Section id="admission" className="bg-gold-50/65">
        <div className="grid grid-cols-1 items-start gap-6 sm:gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12">
          <div className="min-w-0">
            <SectionHeading
              eyebrow="Admissions"
              title="Admission Information"
              align="left"
              description={settings.admissionIntro}
            />

            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:mt-6 sm:gap-4">
              {[
                {
                  icon: "📝",
                  title: "Application",
                  text: settings.admissionApplication,
                  key: "admissionApplication",
                },
                {
                  icon: "📅",
                  title: "Schedule",
                  text: settings.admissionSchedule,
                  key: "admissionSchedule",
                },
                {
                  icon: "📄",
                  title: "Documents",
                  text: settings.admissionDocuments,
                  key: "admissionDocuments",
                },
                {
                  icon: "📞",
                  title: "Enquiry",
                  text: settings.admissionContact,
                  key: "admissionContact",
                },
              ].map((card, idx) => (
                <Reveal3D key={card.title} delay={idx * 0.06}>
                  <article className="card-3d-surface h-full rounded-xl border border-gold-200/80 bg-white p-3 shadow-xs hover:border-gold-400 sm:rounded-2xl sm:p-4">
                    <div className="flex items-center gap-2 sm:gap-2.5">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gold-50 text-sm sm:h-9 sm:w-9 sm:text-lg">
                        {card.icon}
                      </span>
                      <h3 className="text-xs font-bold text-navy-900 sm:text-base">
                        {card.title}
                      </h3>
                    </div>
                    <p
                      data-setting-key={card.key}
                      className="mt-2 line-clamp-3 break-words text-[11px] leading-4 text-slate-600 sm:mt-2.5 sm:line-clamp-none sm:text-[13px] sm:leading-relaxed"
                    >
                      {card.text}
                    </p>
                  </article>
                </Reveal3D>
              ))}
            </div>
          </div>

          <Reveal3D direction="right" className="min-w-0 rounded-2xl border border-gold-200 bg-white p-4 shadow-lg sm:rounded-3xl sm:p-6">
            {site.admissions==="Closed"?<p>Admissions closed</p>:<EnquiryForm />}
          </Reveal3D>
        </div>
      </Section>

      {/* ---------------- OFFICIAL AFFILIATION ---------------- */}
      <Section id="affiliation" className="bg-white">
        <SectionHeading
          eyebrow="Credentials"
          title="School Affiliation"
          description={`${settings.schoolName} is affiliated with the ${settings.board}.`}
        />
        <Reveal3D className="mt-6 sm:mt-10">
          <TiltCard3D maxTilt={3.5} className="group/tilt">
            <div className="overflow-hidden rounded-2xl border border-slate-200 shadow-lg sm:rounded-3xl">
              <div className="grid gap-0 md:grid-cols-[1fr_2fr]">
                <div className="flex flex-col items-center justify-center bg-gradient-to-br from-navy-900 to-navy-800 p-5 text-center text-white sm:p-8">
                  <p className="text-3xl font-extrabold sm:text-4xl">CBSE</p>
                  <p
                    data-setting-key="board"
                    className="mt-1.5 text-[11px] font-semibold uppercase tracking-widest text-gold-300 sm:mt-2 sm:text-xs"
                  >
                    {settings.board}
                  </p>
                  <p className="mt-4 rounded-xl bg-gold-400 px-3.5 py-1.5 text-xs font-extrabold text-navy-900 shadow-sm sm:mt-6 sm:px-4 sm:py-2 sm:text-sm">
                    Affiliation No.{" "}
                    <span data-setting-key="affiliation">{settings.affiliation}</span>
                  </p>
                </div>
                <dl className="divide-y divide-slate-200 bg-white">
                  {[
                    { label: "School", value: settings.schoolName, key: "schoolName" },
                    { label: "Address", value: settings.address, key: "address" },
                    { label: "Board", value: settings.board, key: "board" },
                    { label: "Classes", value: "Pre-Nursery to Class XII", key: "" },
                  ].map((row) => (
                    <div
                      key={row.label}
                      className="flex flex-col gap-0.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-1 sm:px-6 sm:py-4"
                    >
                      <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500 sm:text-xs">
                        {row.label}
                      </dt>
                      <dd
                        data-setting-key={row.key || undefined}
                        className="text-xs font-semibold text-navy-900 sm:text-right sm:text-sm"
                      >
                        {row.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          </TiltCard3D>
        </Reveal3D>
        <div className="mt-5 text-center sm:mt-7">
          <Link
            href="/affiliation"
            className="inline-flex items-center gap-2 rounded-xl border border-navy-800 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-navy-800 transition-all duration-300 hover:bg-navy-800 hover:text-white sm:px-6 sm:py-3 sm:text-sm"
          >
            Full Affiliation Details <span aria-hidden="true">→</span>
          </Link>
        </div>
      </Section>

      {/* ---------------- SOCIAL & MOBILE APP SECTION ---------------- */}
      <Section id="download-app" className="bg-slate-50">
        <div className="space-y-5 sm:space-y-8 xl:space-y-10">
          <Reveal3D>
            <TiltCard3D
              maxTilt={3.5}
              glareColor="rgba(237, 184, 98, 0.22)"
              className="group/tilt"
            >
              <Link
                href="/download"
                className="group relative block overflow-hidden rounded-2xl bg-gradient-to-br from-navy-900 via-navy-800 to-navy-700 p-5 text-white shadow-2xl ring-1 ring-white/15 transition-all duration-300 sm:rounded-3xl sm:p-10 xl:p-12 2xl:p-14"
              >
                <HeroScene3D variant="page" />
                <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-gold-400/15 blur-3xl transition-transform duration-500 group-hover:scale-125" />
                <div className="relative grid gap-4 sm:gap-6 lg:grid-cols-[1.4fr_0.6fr] lg:items-center xl:gap-12">
                  <div>
                    <span className="inline-flex items-center gap-2 rounded-full bg-gold-400/15 px-3 py-0.5 text-[10px] font-bold uppercase tracking-[0.2em] text-gold-300 ring-1 ring-gold-400/40 sm:px-3.5 sm:py-1 sm:text-[11px]">
                      Official Mobile App
                    </span>
                    <h2 className="mt-2.5 text-xl font-extrabold uppercase tracking-tight text-white sm:mt-3 sm:text-3xl xl:text-4xl">
                      Download {settings.shortName} Application
                    </h2>
                    <p className="mt-2 max-w-2xl xl:max-w-3xl text-xs leading-relaxed text-navy-100 sm:mt-3 sm:text-base xl:text-[1.0625rem]">
                      Access live school notices, exam results, events calendar,
                      photo gallery, faculty directory, and admission enquiries on
                      your mobile device.
                    </p>

                    <div className="mt-4 flex flex-wrap gap-1.5 text-[10px] font-bold sm:mt-6 sm:gap-2.5 sm:text-xs">
                      {[
                        "Android (APK)",
                        "Google Play Store",
                        "iOS (iPhone & iPad)",
                        "Apple App Store",
                      ].map((badge) => (
                        <span
                          key={badge}
                          className="rounded-lg bg-white/10 px-2.5 py-1 text-white ring-1 ring-white/20 backdrop-blur-xs sm:rounded-xl sm:px-3.5 sm:py-1.5"
                        >
                          {badge}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col items-start gap-2 sm:gap-3 lg:items-end lg:text-right">
                    <span className="btn-shimmer inline-flex items-center gap-2.5 rounded-xl bg-gold-400 px-5 py-3 text-xs font-extrabold uppercase tracking-wider text-navy-900 shadow-lg transition-all duration-300 group-hover:bg-gold-300 sm:gap-3 sm:rounded-2xl sm:px-6 sm:py-4 sm:text-sm xl:px-8 xl:py-4.5 xl:text-[15px]">
                      <span>⬇</span>
                      <span>Download Application</span>
                      <span
                        aria-hidden="true"
                        className="transition-transform duration-300 group-hover:translate-x-1"
                      >
                        →
                      </span>
                    </span>
                    <span className="text-[11px] font-medium text-navy-100 sm:text-xs">
                      Tap to choose Android, iOS, Play Store or App Store
                    </span>
                  </div>
                </div>
              </Link>
            </TiltCard3D>
          </Reveal3D>

          {/* Connected Social Row — Swipeable on Mobile, Grid on Larger Screens */}
          {(() => {
            const socialCards = [
              {
                href: settings.youtube,
                label: "YouTube",
                shortTag: "YT",
                title: "School Moments",
                desc: "Annual functions, campus highlights & event films.",
                sub: "Watch Videos",
                accent: "from-red-500 via-red-500 to-orange-400",
                badgeBg: "bg-red-50 text-red-600 ring-1 ring-red-100",
                iconBg: "bg-gradient-to-br from-red-500 to-orange-500 text-white",
                hoverRing: "hover:border-red-200 hover:shadow-[0_18px_38px_-12px_rgba(239,68,68,0.18)]",
              },
              {
                href: settings.facebook,
                label: "Facebook",
                shortTag: "FB",
                title: "School Community",
                desc: "Announcements, achievements & parent updates.",
                sub: "Join Community",
                accent: "from-blue-600 via-blue-500 to-sky-400",
                badgeBg: "bg-blue-50 text-blue-600 ring-1 ring-blue-100",
                iconBg: "bg-gradient-to-br from-blue-600 to-sky-500 text-white",
                hoverRing: "hover:border-blue-200 hover:shadow-[0_18px_38px_-12px_rgba(37,99,235,0.18)]",
              },
              {
                href: settings.twitter,
                label: "X (Twitter)",
                shortTag: "X",
                title: "Campus Bulletins",
                desc: "Quick official updates, alerts & announcements.",
                sub: "Follow Updates",
                accent: "from-slate-900 via-slate-800 to-slate-600",
                badgeBg: "bg-slate-100 text-slate-800 ring-1 ring-slate-200",
                iconBg: "bg-slate-900 text-white",
                hoverRing: "hover:border-slate-300 hover:shadow-[0_18px_38px_-12px_rgba(15,23,42,0.18)]",
              },
              {
                href: settings.instagram,
                label: "Instagram",
                shortTag: "IG",
                title: "Campus Life",
                desc: "Daily student activities, photos & celebrations.",
                sub: "View Photos",
                accent: "from-purple-600 via-fuchsia-500 to-pink-500",
                badgeBg: "bg-pink-50 text-pink-600 ring-1 ring-pink-100",
                iconBg: "bg-gradient-to-br from-purple-600 to-pink-500 text-white",
                hoverRing: "hover:border-pink-200 hover:shadow-[0_18px_38px_-12px_rgba(219,39,119,0.18)]",
              },
              {
                href: settings.whatsapp,
                label: "WhatsApp",
                shortTag: "WA",
                title: "School Updates",
                desc: "Instant circulars, schedules & important notices.",
                sub: "Get Alerts",
                accent: "from-emerald-600 via-emerald-500 to-green-400",
                badgeBg: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100",
                iconBg: "bg-gradient-to-br from-emerald-600 to-green-500 text-white",
                hoverRing: "hover:border-emerald-200 hover:shadow-[0_18px_38px_-12px_rgba(16,185,129,0.18)]",
              },
            ].filter((soc) => Boolean(soc.href));

            const gridCols =
              socialCards.length >= 5
                ? "lg:grid-cols-5"
                : "lg:grid-cols-4";

            return (
              <div className={`-mx-3.5 flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain px-3.5 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-5 sm:overflow-visible sm:px-0 sm:pb-0 ${gridCols} xl:gap-6`}>
                {socialCards.map((soc) => (
              <a
                key={soc.label}
                href={soc.href}
                target="_blank"
                rel="noopener noreferrer"
                className={`group relative flex w-[68%] shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_6px_22px_rgba(6,36,38,0.05)] transition-all duration-300 hover:-translate-y-1 sm:h-full sm:w-auto ${soc.hoverRing}`}
              >
                <div className={`h-1.5 w-full bg-gradient-to-r ${soc.accent}`} />
                <div className="flex flex-1 flex-col p-4 sm:p-6 xl:p-7">
                  <div className="flex items-center justify-between gap-2 sm:gap-3">
                    <span
                      className={`inline-flex w-fit rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.14em] sm:px-3 sm:py-1 ${soc.badgeBg}`}
                    >
                      {soc.label}
                    </span>
                    <span
                      aria-hidden="true"
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[10px] font-black tracking-tight shadow-xs transition-transform duration-300 group-hover:scale-110 sm:h-9 sm:w-9 sm:text-[11px] ${soc.iconBg}`}
                    >
                      {soc.shortTag}
                    </span>
                  </div>

                  <h3 className="mt-3 text-base font-extrabold tracking-tight text-navy-900 sm:mt-4 sm:text-lg xl:text-xl">
                    {soc.title}
                  </h3>

                  <p className="mt-1 flex-1 text-xs leading-5 text-slate-500 sm:mt-1.5 sm:text-[13px] sm:leading-relaxed">
                    {soc.desc}
                  </p>

                  <div className="mt-3.5 flex items-center justify-between border-t border-slate-100 pt-3 text-xs font-bold text-slate-700 transition-colors group-hover:text-navy-900 sm:mt-5 sm:pt-3.5 sm:text-[13px]">
                    <span>{soc.sub}</span>
                    <span
                      aria-hidden="true"
                      className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-navy-900 transition-all duration-300 group-hover:translate-x-0.5 group-hover:bg-navy-900 group-hover:text-white sm:h-7 sm:w-7"
                    >
                      →
                    </span>
                  </div>
                </div>
              </a>
            ))}
          </div>
            );
          })()}
        </div>
      </Section>

      {/* ---------------- CONTACT & SIDE-BY-SIDE CAMPUS MAP ---------------- */}
      <Section id="contact" className="bg-navy-900">
        <SectionHeading
          eyebrow="Get in Touch"
          title="Visit or Contact Our Campus"
          tone="dark"
          description="We are happy to help parents and students with any query about the school."
        />

        <div className="mt-6 grid gap-4 sm:mt-10 sm:gap-6 lg:grid-cols-[1.45fr_0.95fr] lg:items-stretch xl:gap-8">
          {/* Embedded Map Left */}
          <div className="overflow-hidden rounded-2xl bg-white p-2.5 shadow-2xl sm:rounded-3xl sm:p-3 xl:p-4">
            <div className="relative h-52 w-full overflow-hidden rounded-xl sm:h-72 sm:rounded-2xl lg:h-[380px] xl:h-[430px] 2xl:h-[460px]">
              <iframe
                title="School location map"
                src={mapsEmbed}
                className="h-full w-full border-0"
                loading="lazy"
                referrerPolicy="strict-origin-when-cross-origin"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2.5 p-3 sm:gap-3 sm:p-4">
              <div className="min-w-0">
                <p
                  data-setting-key="schoolName"
                  className="text-xs font-bold text-navy-900 sm:text-sm"
                >
                  📍 {settings.schoolName}
                </p>
                <p data-setting-key="address" className="text-[11px] text-slate-500 sm:text-xs">
                  {settings.address}
                </p>
              </div>
              <a
                href={mapsLink}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-xl bg-navy-800 px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-white transition hover:bg-navy-900 sm:px-5 sm:py-2.5 sm:text-xs"
              >
                Open in Google Maps
              </a>
            </div>
          </div>

          {/* Contact Cards Stack Right */}
          <div className="flex flex-col justify-between gap-3 sm:gap-4 xl:gap-5">
            {[
              {
                icon: "📍",
                label: "Campus Address",
                value: settings.address,
                key: "address",
              },
              {
                icon: "📞",
                label: "School Office Phone",
                value: settings.phone,
                key: "phone",
              },
              {
                icon: "✉️",
                label: "Official Email",
                value: settings.email,
                key: "email",
              },
            ].map((item) => (
              <div
                key={item.label}
                className="flex flex-1 items-start gap-3 rounded-2xl bg-navy-800/85 p-3.5 ring-1 ring-white/10 transition-colors hover:ring-gold-400/50 sm:gap-4 sm:p-5 xl:p-6"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gold-400/15 text-base ring-1 ring-gold-400/30 sm:h-11 sm:w-11 sm:text-xl xl:h-12 xl:w-12">
                  {item.icon}
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-gold-300 sm:text-xs">
                    {item.label}
                  </p>
                  <p
                    data-setting-key={item.key}
                    className="mt-1 break-words text-xs font-semibold leading-relaxed text-white sm:mt-1.5 sm:text-sm xl:text-[15px]"
                  >
                    {item.value}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </Section>
    </>
  );
}
