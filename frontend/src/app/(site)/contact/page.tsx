import type { Metadata } from "next";
import Link from "next/link";
import { EnquiryForm } from "@/components/enquiry-form";
import { PageHero, Section, SectionHeading } from "@/components/ui";
import { getWebsiteSettings } from "@/lib/website-settings";
import { buildMapsLinks, toPhoneHref } from "@/lib/website-settings-schema";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Contact Us",
  description:
    "Contact De-Paul Senior Secondary School – address, phone number, email, location map and enquiry form.",
};

export default async function ContactPage() {
  const settings = await getWebsiteSettings();
  const phoneHref = toPhoneHref(settings.phone);
  const { mapsLink, mapsEmbed } = buildMapsLinks(
    settings.mapQuery,
    settings.schoolLat,
    settings.schoolLng,
  );

  const cards = [
    {
      icon: "📍",
      label: "Address",
      value: settings.address,
      href: mapsLink,
    },
    { icon: "📞", label: "Phone", value: settings.phone, href: `tel:${phoneHref}` },
    { icon: "✉️", label: "Email", value: settings.email, href: `mailto:${settings.email}` },
  ];

  return (
    <>
      <PageHero
        breadcrumb="Contact"
        title="Get in Touch"
        subtitle="We are glad to answer questions from parents, students and visitors. Reach us by phone, email or a visit to the campus."
      />

      <Section>
        <SectionHeading
          eyebrow="Contact"
          title="School Contact Details"
          description="The school office remains open on all working days. Please call before planning a visit."
        />
        <div className="mt-5 grid gap-3 sm:mt-8 sm:gap-5 md:grid-cols-3">
          {cards.map((card) => (
            <a
              key={card.label}
              href={card.href}
              target={card.label === "Address" ? "_blank" : undefined}
              rel={card.label === "Address" ? "noopener noreferrer" : undefined}
              className="flex min-w-0 items-start gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm transition hover:-translate-y-0.5 hover:border-gold-300 hover:shadow-lg sm:block sm:p-6"
            >
              <span className="text-2xl sm:text-3xl" aria-hidden>
                {card.icon}
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-widest text-gold-600 sm:mt-3 sm:text-xs">
                  {card.label}
                </p>
                <p className="mt-1 break-words text-xs font-semibold leading-relaxed text-navy-800 sm:mt-2 sm:text-sm">
                  {card.value}
                </p>
              </div>
            </a>
          ))}
        </div>

        <div className="mt-6 grid gap-5 sm:mt-10 sm:gap-8 lg:grid-cols-[1fr_1fr]">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="relative h-56 sm:h-72 lg:h-96">
              <iframe
                title="School location map"
                src={mapsEmbed}
                className="h-full w-full border-0"
                loading="lazy"
                referrerPolicy="strict-origin-when-cross-origin"
              />
            </div>
            <div className="p-4 sm:p-5">
              <h3 className="text-sm font-bold text-navy-800">
                📍 {settings.schoolName}
              </h3>
              <p className="mt-1 text-xs text-slate-600 sm:text-sm">{settings.address}</p>
              <a
                href={mapsLink}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-block rounded-lg bg-navy-800 px-4 py-2 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-navy-700 sm:mt-4 sm:px-5 sm:py-2.5"
              >
                📍 Open in Google Maps
              </a>
            </div>
          </div>

          <div className="space-y-4 sm:space-y-6">
            <EnquiryForm />
            <div className="rounded-xl bg-navy-900 p-4 text-white sm:p-6">
              <h3 className="text-sm font-bold uppercase tracking-widest text-gold-300">
                Official links
              </h3>
              <div className="mt-4 flex flex-wrap gap-3">
                {settings.youtube && (
                  <a
                    href={settings.youtube}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-full bg-gold-400 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-navy-900 transition hover:bg-gold-300"
                  >
                    ▶ YouTube Channel
                  </a>
                )}
                {settings.magazine && (
                  <a
                    href={settings.magazine}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-full bg-white/10 px-5 py-2.5 text-xs font-bold uppercase tracking-wider ring-1 ring-white/30 transition hover:bg-white/20"
                  >
                    ▤ School Magazine
                  </a>
                )}
                <Link
                  href="/affiliation"
                  className="rounded-full bg-white/10 px-5 py-2.5 text-xs font-bold uppercase tracking-wider ring-1 ring-white/30 transition hover:bg-white/20"
                >
                  Affiliation
                </Link>
              </div>
            </div>
          </div>
        </div>
      </Section>
    </>
  );
}
