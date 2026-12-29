import type { Metadata } from "next";
import { Crest } from "@/components/crest";
import { SiteImage } from "@/components/site-image-provider";
import {
  FeatureRow,
  InfoCard,
  PageHero,
  Section,
  SectionHeading,
} from "@/components/ui";
import { getWebsiteSettings } from "@/lib/website-settings";
import { ACADEMICS, FACILITIES } from "@/lib/site";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "About Us",
  description:
    "About De-Paul Senior Secondary School – CBSE affiliated school offering classes from Pre-Nursery to Class XII.",
};

export default async function AboutPage() {
  const settings = await getWebsiteSettings();

  return (
    <>
      <PageHero
        breadcrumb="About Us"
        title="About the School"
        subtitle={`${settings.schoolName} has been serving the educational needs of the region for more than two decades.`}
      />

      <Section>
        <div className="grid gap-6 sm:gap-10 lg:grid-cols-[1.1fr_1fr] lg:items-center">
          <div>
            <SectionHeading
              eyebrow="Our Story"
              title="A place to learn and grow"
              align="left"
              description={`${settings.schoolName} was established in ${settings.established} at ${settings.address}. The school is affiliated to the ${settings.board}, New Delhi with affiliation number ${settings.affiliation}.`}
            />
            <p className="mt-4 text-xs leading-relaxed text-slate-600 sm:mt-5 sm:text-sm">
              From its earliest days the school has focused on giving children of
              Asika and the surrounding villages a disciplined, value-based
              education. Classrooms are kept deliberately welcoming so that every
              learner feels safe to ask questions, make mistakes and improve. Over
              the years the school has grown into a full senior secondary
              institution offering Science at the senior secondary level.
            </p>
            <p className="mt-3 text-xs leading-relaxed text-slate-600 sm:mt-4 sm:text-sm">
              Alongside academics, students take part in sports, cultural
              programmes, science exhibitions, debates and community activities so
              that they leave school as confident and responsible young people.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2.5 sm:mt-8 sm:gap-3">
              <FeatureRow icon="📍" label="Location" value="Asika, Ganjam, Odisha" />
              <FeatureRow icon="🎓" label="Board" value={settings.board} />
              <FeatureRow icon="🏷️" label="Affiliation No." value={settings.affiliation} />
              <FeatureRow icon="🏛️" label="Classes" value="Pre-Nursery to Class XII" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-1">
            <div className="relative h-36 overflow-hidden rounded-xl shadow-lg sm:h-64 sm:rounded-2xl lg:h-80">
              <SiteImage
                slot="aboutCampus"
                alt="School building"
                fill
                className="object-cover"
              />
            </div>
            <div className="relative h-36 overflow-hidden rounded-xl shadow-lg sm:h-48 sm:rounded-2xl">
              <SiteImage
                slot="aboutLibrary"
                alt="School library"
                fill
                className="object-cover"
              />
            </div>
          </div>
        </div>
      </Section>

      <Section className="bg-navy-900">
        <div className="grid gap-3.5 sm:gap-6 md:grid-cols-3">
          {[
            {
              title: "Our Vision",
              body: "To be a school where every child is known, valued and guided towards a purposeful life of learning and service.",
            },
            {
              title: "Our Mission",
              body: "To deliver quality CBSE education through committed teaching, disciplined routines, co-curricular opportunity and constant encouragement.",
            },
            {
              title: "Our Values",
              body: "Respect, honesty, responsibility, compassion and hard work — the values that shape daily life in our school.",
            },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-xl bg-navy-800/70 p-4 ring-1 ring-navy-700 sm:p-6"
            >
              <Crest className="h-8 w-8 sm:h-10 sm:w-10" />
              <h3 className="mt-3 text-base font-bold text-white sm:mt-4 sm:text-lg">{item.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-navy-200 sm:mt-2 sm:text-sm">
                {item.body}
              </p>
            </div>
          ))}
        </div>
      </Section>


      <Section>
        <SectionHeading eyebrow="Programmes" title="What We Offer" />
        <div className="mt-6 grid grid-cols-2 gap-2.5 sm:mt-10 sm:gap-5 md:grid-cols-3">
          {ACADEMICS.map((item) => (
            <InfoCard key={item.title} icon={item.icon} title={item.title}>
              {item.description}
            </InfoCard>
          ))}
        </div>
        <div className="mt-5 grid grid-cols-2 gap-2.5 sm:mt-10 sm:gap-5 lg:grid-cols-3">
          {FACILITIES.slice(0, 3).map((item) => (
            <InfoCard key={item.title} icon={item.icon} title={item.title}>
              {item.description}
            </InfoCard>
          ))}
        </div>
      </Section>
    </>
  );
}
