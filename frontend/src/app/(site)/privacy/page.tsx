import type { Metadata } from "next";
import { SCHOOL } from "@/lib/site";

export const metadata: Metadata = {
  title: `Privacy Policy & Terms | ${SCHOOL.shortName}`,
  description: `How ${SCHOOL.name} collects, protects, and manages website, enquiry, and portal data.`,
};

export default function PrivacyPolicyPage() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <p className="text-xs font-bold uppercase tracking-widest text-amber-700">
        Compliance &amp; Data Protection
      </p>
      <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900">
        Privacy Policy &amp; Terms of Use
      </h1>
      <p className="mt-2 text-xs text-slate-500">
        Last updated: January 2027 • {SCHOOL.name}
      </p>

      <div className="mt-8 space-y-6 text-sm leading-7 text-slate-700">
        <section>
          <h2 className="text-lg font-bold text-slate-900">1. Information We Collect</h2>
          <p className="mt-2">
            We collect only the information needed to operate school services: admission enquiries submitted by parents or guardians (name, phone number, email, message), student portal credentials and academic results managed by authorized staff, and staff/accountant/principal login records for administration.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-bold text-slate-900">2. How Information Is Used &amp; Protected</h2>
          <p className="mt-2">
            Personal data is used solely for school admissions, academic publishing, internal financial monitoring, and security auditing. Passwords are stored as bcrypt hashes, sessions use HttpOnly cookies, and accounting records remain synchronized read-only from the school&apos;s TallyPrime system — TallyPrime passwords are never collected or stored on this website.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-bold text-slate-900">3. Students Under 18 &amp; Parental Consent</h2>
          <p className="mt-2">
            Student portal accounts are issued directly by the school administration for enrolled students with parental/guardian awareness in accordance with applicable Indian data protection guidelines (including the DPDP Act). We do not display third-party advertising trackers on this website.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-bold text-slate-900">4. Data Sharing &amp; Retention</h2>
          <p className="mt-2">
            Data is hosted on secure cloud infrastructure (Supabase PostgreSQL and website hosting providers) and is never sold to third parties. Financial and academic records are retained per CBSE and statutory school accounting requirements.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-bold text-slate-900">5. Data Deletion, Security Reports &amp; Contact</h2>
          <p className="mt-2">
            Parents, guardians, or staff requesting correction or deletion of personal records (where permitted by law), or reporting a suspected security issue, may contact the school office:
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>Email: <a href={`mailto:${SCHOOL.email}`} className="font-semibold text-teal-700 hover:underline">{SCHOOL.email}</a></li>
            <li>Phone: {SCHOOL.phone}</li>
            <li>Address: {SCHOOL.address}</li>
          </ul>
        </section>
      </div>
    </main>
  );
}
