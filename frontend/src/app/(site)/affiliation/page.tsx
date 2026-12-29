import type { Metadata } from "next";
import Link from "next/link";
import { PageHero, Section, SectionHeading } from "@/components/ui";
import { getMandatoryDisclosureContentRecord } from "@/lib/mandatory-disclosure-content";
import { getWebsiteSettings } from "@/lib/website-settings";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "School Affiliation",
  description:
    "CBSE affiliation details of De-Paul Senior Secondary School.",
};

export default async function AffiliationPage() {
  const [settings, disclosure] = await Promise.all([
    getWebsiteSettings(),
    getMandatoryDisclosureContentRecord(),
  ]);

  const rows = disclosure.content.generalInformation.fields.map((row) => {
    const key = row.label.trim().toLowerCase();
    if (key === "school email") return { ...row, value: settings.email };
    if (key === "school telephone") return { ...row, value: settings.phone };
    if (key === "address") return { ...row, value: settings.address };
    if (key === "affiliation number") {
      return { ...row, value: settings.affiliation };
    }
    if (key === "principal") {
      return { ...row, value: row.value.trim() || settings.principalName };
    }
    if (key === "chairman") {
      return { ...row, value: row.value.trim() || settings.chairmanName };
    }
    return row;
  });

  return (
    <>
      <PageHero
        breadcrumb="Affiliation"
        title="School Affiliation"
        subtitle={`${settings.schoolName} is affiliated with the ${settings.board}, New Delhi.`}
      />

      <Section>
        <div className="grid gap-8 lg:grid-cols-[1fr_2fr]">
          <div className="rounded-2xl bg-navy-800 p-8 text-center text-white shadow-lg">
            <p className="text-5xl font-extrabold tracking-tight">CBSE</p>
            <p className="mt-3 text-xs font-semibold uppercase tracking-widest text-gold-300">
              {settings.board}
            </p>
            <div className="mt-8 rounded-xl bg-white/10 p-5 ring-1 ring-white/20">
              <p className="text-[11px] font-bold uppercase tracking-widest text-gold-300">
                Affiliation No.
              </p>
              <p className="mt-1 text-3xl font-extrabold">
                {settings.affiliation}
              </p>
            </div>
            <p className="mt-8 text-xs leading-relaxed text-navy-200">
              Parents may verify the affiliation status of the school on the
              official CBSE website using the affiliation number above.
            </p>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 shadow-sm">
            <table className="w-full text-left text-xs sm:text-sm">
              <tbody className="divide-y divide-slate-200 bg-white">
                {[
                  { label: "School", value: settings.schoolName },
                  { label: "Location", value: "Asika, Ganjam, Odisha" },
                  { label: "Board", value: settings.board },
                  { label: "Affiliation Number", value: settings.affiliation },
                  { label: "Classes", value: "Pre-Nursery to Class XII" },
                  { label: "Streams", value: "Science" },
                  { label: "Medium", value: "English" },
                ].map((row) => (
                  <tr key={row.label}>
                    <th className="w-2/5 bg-slate-50 px-3.5 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 sm:w-1/3 sm:px-5 sm:py-4 sm:text-xs">
                      {row.label}
                    </th>
                    <td className="break-words px-3.5 py-3 font-semibold text-navy-800 sm:px-5 sm:py-4">
                      {row.value}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="mt-8 rounded-2xl border border-gold-200 bg-gold-50 p-4 sm:mt-12 sm:p-7">
          <SectionHeading
            eyebrow="Official Information"
            title="School particulars"
            align="left"
            description="Key particulars of the school as per official records."
          />
          <div className="mt-5 overflow-x-auto rounded-xl bg-white sm:mt-6">
            <table className="w-full text-left text-xs sm:text-sm">
              <tbody className="divide-y divide-slate-200">
                {rows.map((row) => (
                  <tr key={row.label}>
                    <th className="w-1/2 bg-slate-50 px-3.5 py-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 sm:px-5 sm:py-3.5 sm:text-xs">
                      {row.label}
                    </th>
                    <td className="break-words px-3.5 py-2.5 font-semibold text-navy-800 sm:px-5 sm:py-3.5">
                      {row.value}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/mandatory-disclosure"
              className="rounded-lg bg-navy-800 px-6 py-3 text-sm font-bold uppercase tracking-wider text-white transition hover:bg-navy-700"
            >
              Mandatory Disclosure
            </Link>
            <Link
              href="/book-list"
              className="rounded-lg border border-navy-800 px-6 py-3 text-sm font-bold uppercase tracking-wider text-navy-800 transition hover:bg-navy-800 hover:text-white"
            >
              Book List 2026-27
            </Link>
          </div>
        </div>
      </Section>
    </>
  );
}
