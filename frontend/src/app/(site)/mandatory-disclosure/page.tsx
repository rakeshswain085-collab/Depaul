import type { Metadata } from "next";
import { PageHero, Section } from "@/components/ui";
import { getMandatoryDisclosureContentRecord } from "@/lib/mandatory-disclosure-content";
import { getWebsiteSettings } from "@/lib/website-settings";
import GeneralInformationRows from "@/components/mandatory-disclosure/GeneralInformationRows";
import PublicStaffDirectory from "@/components/mandatory-disclosure/PublicStaffDirectory";
import PublicDisclosureDocuments from "@/components/mandatory-disclosure/PublicDisclosureDocuments";
import PublicResultsAcademics from "@/components/mandatory-disclosure/PublicResultsAcademics";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mandatory Disclosure",
  description:
    "Mandatory public disclosure of De-Paul Senior Secondary School, including certificates, academic results, staff information and school infrastructure.",
};

const DEFAULT_INSPECTION_VIDEO =
  "https://youtube.com/shorts/Oe0hNT0qmbA?feature=shared";

function SectionHeading({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description?: string;
}) {
  return (
    <div className="mb-4 sm:mb-7">
      <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-amber-600 sm:text-xs">
        {eyebrow}
      </p>

      <h2 className="mt-1.5 text-xl font-extrabold tracking-tight text-navy-900 sm:mt-2 sm:text-3xl">
        {title}
      </h2>

      {description && (
        <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-slate-500 sm:mt-2 sm:text-sm sm:leading-6">
          {description}
        </p>
      )}
    </div>
  );
}

function DisclosureTable({
  rows,
}: {
  rows: { label: string; value: string }[];
}) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <dl className="divide-y divide-slate-100">
        {rows.map((row, index) => (
          <div
            key={row.label}
            className={`grid gap-1 px-3.5 py-3 sm:grid-cols-2 sm:gap-6 sm:px-5 sm:py-4 ${
              index % 2 === 0 ? "bg-white" : "bg-slate-50/70"
            }`}
          >
            <dt className="text-[11px] font-bold uppercase leading-5 tracking-wide text-slate-500 sm:text-xs">
              {row.label}
            </dt>

            <dd className="text-xs font-semibold leading-5 text-navy-800 sm:text-right sm:text-sm sm:leading-6">
              {row.value}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export default async function MandatoryDisclosurePage() {
  const [{ content }, settings] = await Promise.all([
    getMandatoryDisclosureContentRecord(),
    getWebsiteSettings(),
  ]);

  const generalRows = content.generalInformation.fields.map((row) => {
    const key = row.label.trim().toLowerCase();
    if (key === "principal") {
      return {
        label: row.label,
        value: row.value.trim() || settings.principalName,
      };
    }
    if (key === "chairman") {
      return {
        label: row.label,
        value: row.value.trim() || settings.chairmanName,
      };
    }
    return row;
  });

  const infra = content.schoolInfrastructure;
  const infraRows = [
    { label: "Total Campus Area", value: `${infra.campusArea} sq. mtr.` },
    { label: "Number of Classrooms", value: String(infra.classrooms) },
    { label: "Classroom Size", value: `${infra.classroomSize} sq. mtr.` },
    {
      label: "Composite Science Laboratory",
      value: `1 — ${infra.scienceLabSize} sq. mtr.`,
    },
    {
      label: "Computer Laboratory",
      value: `1 — ${infra.computerLabSize} sq. mtr.`,
    },
    {
      label: "Mathematics Laboratory",
      value: `1 — ${infra.mathematicsLabSize} sq. mtr.`,
    },
    { label: "Internet Facility", value: infra.internetFacility ? "Yes" : "No" },
    {
      label: "Girls' Toilets",
      value: String(infra.girlsToilets).padStart(2, "0"),
    },
    {
      label: "Boys' Toilets",
      value: String(infra.boysToilets).padStart(2, "0"),
    },
  ];

  const inspection = content.campusInspection;
  const inspectionVideoUrl =
    inspection.videoUrl?.trim() || DEFAULT_INSPECTION_VIDEO;

  return (
    <>
      <PageHero
        breadcrumb="Mandatory Disclosure"
        title="Mandatory Public Disclosure"
        subtitle="Transparent access to school information, statutory certificates, academic records, staff details and infrastructure."
      />

      <Section>
        <div className="mx-auto w-full space-y-8 sm:space-y-14">
          {/* 01 — GENERAL INFORMATION */}
          <section>
            <SectionHeading
              eyebrow="01 — School Details"
              title={content.generalInformation.title || "General Information"}
              description={
                content.generalInformation.description ||
                `Official information about ${settings.schoolName}.`
              }
            />

            <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200 shadow-sm sm:mt-6">
              <div className="bg-navy-800 px-4 py-3 sm:px-5 sm:py-4">
                <h3 className="text-xs font-bold uppercase tracking-widest text-amber-300 sm:text-sm">
                  School Information
                </h3>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <tbody className="divide-y divide-slate-200 bg-white">
                    <GeneralInformationRows fallbackRows={generalRows} />
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          {/* 02 — DOCUMENTS AND CERTIFICATES */}
          <section>
            <SectionHeading
              eyebrow="02 — Statutory Documents"
              title="Documents & Certificates"
              description="Access the school's affiliation documents, statutory certificates and other mandatory records."
            />

            <PublicDisclosureDocuments />
          </section>

          {/* 03 — RESULTS AND ACADEMICS */}
          <section id="results-academics">
            <SectionHeading
              eyebrow="03 — Academic Records"
              title="Results & Academics"
              description="Academic records, fee structure and examination results."
            />

            <PublicResultsAcademics />
          </section>

          {/* 04 — STAFF INFORMATION */}
          <section id="staff-information" className="scroll-mt-24">
            <SectionHeading
              eyebrow="04 — Human Resources"
              title="Staff Information"
              description="Teaching staff, school leadership and student-teacher ratio."
            />

            <PublicStaffDirectory />
          </section>

          {/* 05 — SCHOOL INFRASTRUCTURE */}
          <section>
            <SectionHeading
              eyebrow="05 — Campus Facilities"
              title={infra.title || "School Infrastructure"}
              description={
                infra.description ||
                "Campus area, classrooms, laboratories, sanitation facilities and digital connectivity."
              }
            />

            <div className="mb-4 grid grid-cols-2 gap-2.5 sm:mb-5 sm:gap-4 lg:grid-cols-4">
              {[
                {
                  label: "Campus Area",
                  value: infra.campusArea,
                  unit: "sq. mtr.",
                },
                {
                  label: "Classrooms",
                  value: String(infra.classrooms),
                  unit: "Rooms",
                },
                {
                  label: "Science Lab",
                  value: infra.scienceLabSize,
                  unit: "sq. mtr.",
                },
                {
                  label: "Computer Lab",
                  value: infra.computerLabSize,
                  unit: "sq. mtr.",
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm sm:rounded-2xl sm:p-5"
                >
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 sm:text-xs">
                    {item.label}
                  </p>

                  <p className="mt-1.5 text-xl font-extrabold text-navy-800 sm:mt-3 sm:text-2xl">
                    {item.value}
                  </p>

                  <p className="mt-0.5 text-[11px] font-medium text-slate-400 sm:mt-1 sm:text-xs">
                    {item.unit}
                  </p>
                </div>
              ))}
            </div>

            <DisclosureTable rows={infraRows} />
          </section>

          {/* SCHOOL INSPECTION VIDEO */}
          {inspection.published !== false && (
            <section>
              <div className="overflow-hidden rounded-2xl bg-navy-900 text-white shadow-lg">
                <div className="grid gap-6 p-6 sm:grid-cols-[1fr_auto] sm:items-center sm:p-8">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-300">
                      Campus Inspection
                    </p>

                    <h2 className="mt-3 text-xl font-extrabold sm:text-2xl">
                      {inspection.title || "Explore Our School Infrastructure"}
                    </h2>

                    <p className="mt-2 max-w-xl text-sm leading-6 text-slate-300">
                      {inspection.description ||
                        `Watch the school inspection video covering the campus and infrastructure facilities of ${settings.schoolName}.`}
                    </p>
                  </div>

                  <a
                    href={inspectionVideoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-3 rounded-xl bg-amber-400 px-6 py-4 text-sm font-bold text-navy-900 transition-colors hover:bg-amber-300"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      className="h-5 w-5"
                      aria-hidden="true"
                    >
                      <path d="M8 5v14l11-7z" />
                    </svg>
                    Watch Inspection Video
                  </a>
                </div>
              </div>
            </section>
          )}

          {/* PUBLIC INFORMATION AND ENQUIRIES */}
          <section>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 sm:p-8">
              <div className="flex items-start gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-navy-700 shadow-sm">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    className="h-5 w-5"
                    aria-hidden="true"
                  >
                    <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" />
                    <path d="m9 12 2 2 4-4" />
                  </svg>
                </div>

                <div>
                  <h2 className="text-lg font-extrabold text-navy-800">
                    Public Information & Enquiries
                  </h2>

                  <p className="mt-2 text-sm leading-7 text-slate-600">
                    Parents and members of the public may contact the school
                    administration for additional information regarding
                    mandatory disclosures, certificates, academic records and
                    school facilities.
                  </p>

                  <a
                    href={`mailto:${settings.email}`}
                    className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-navy-700 underline decoration-amber-500 decoration-2 underline-offset-4 hover:text-amber-700"
                  >
                    {settings.email}
                    <span aria-hidden="true">↗</span>
                  </a>
                </div>
              </div>
            </div>
          </section>
        </div>
      </Section>
    </>
  );
}
