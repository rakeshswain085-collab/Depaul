"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { SiteImage } from "@/components/site-image-provider";
import type { CurrentStudent } from "@/lib/student-auth";
import { SCHOOL_CLASSES } from "@/lib/school-classes";

export type StudentExamResultItem = {
  academicYear: string;
  className: string;
  examinationKey: string;
  examinationName: string;
  examinationDate: string | null;
  serialNumber: string;
  rollNumber: string;
  studentName: string;
  subjects: Array<{
    subject: string;
    maxMarks: number | string;
    marksObtained: number | string;
    grade?: string;
    remarks?: string;
  }>;
  totalMarks: number | string;
  maximumMarks: number | string;
  percentage: number | string;
  finalGrade: string;
  resultStatus: string;
  publishedAt: string | null;
};

export type StudentBookItem = {
  id: string;
  title: string;
  author: string;
  subject: string;
  className: string;
  publisher: string;
  academicYear: string;
  price: number | null;
};

export type StudentNoticeItem = {
  id: string;
  title: string;
  description: string;
  date: string;
  pdfUrl: string;
  isLatest: boolean;
};

export type StudentEventItem = {
  id: string;
  title: string;
  description: string;
  eventDate: string;
  venue: string;
  status: string;
};

type Props = {
  student: CurrentStudent;
  schoolName: string;
  initialResults: StudentExamResultItem[];
  availableExams: Array<{ examinationKey: string; examinationName: string }>;
  initialBooks: StudentBookItem[];
  initialNotices: StudentNoticeItem[];
  initialEvents: StudentEventItem[];
  signOutAction: () => Promise<void>;
};

export function StudentDashboardClient({
  student,
  schoolName,
  initialResults,
  availableExams,
  initialBooks,
  initialNotices,
  initialEvents,
  signOutAction,
}: Props) {
  const [activeTab, setActiveTab] = useState<
    "overview" | "results" | "books" | "notices"
  >("overview");
  const [lookupExamKey, setLookupExamKey] = useState(
    availableExams[0]?.examinationKey ?? "",
  );
  const [lookupRoll, setLookupRoll] = useState(student.rollNumber);
  const [lookupResult, setLookupResult] =
    useState<StudentExamResultItem | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState("");

  const classLabel =
    SCHOOL_CLASSES.find((c) => c.value === student.className)?.label ??
    `Class ${student.className}`;

  const displayedResults =
    lookupResult !== null
      ? [
          lookupResult,
          ...initialResults.filter(
            (r) =>
              !(
                r.examinationKey === lookupResult.examinationKey &&
                r.rollNumber === lookupResult.rollNumber
              ),
          ),
        ]
      : initialResults;

  async function handleQuickResultLookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!lookupExamKey || !lookupRoll.trim()) return;
    setLookupLoading(true);
    setLookupError("");
    try {
      const params = new URLSearchParams({
        academicYear: student.academicYear,
        className: student.className,
        examinationKey: lookupExamKey,
        rollNumber: lookupRoll.trim(),
      });
      const response = await fetch(
        `/api/exam-results/lookup?${params.toString()}`,
        { cache: "no-store" },
      );
      const data = await response.json();
      if (!response.ok || !data.success || !data.result) {
        setLookupError(
          data.message || "No published result found for that roll number.",
        );
        return;
      }
      setLookupResult(data.result as StudentExamResultItem);
    } catch {
      setLookupError("Unable to retrieve result right now.");
    } finally {
      setLookupLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      {/* Top Bar */}
      <header className="border-b border-slate-200 bg-[#0b1930] text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <SiteImage
              slot="schoolLogo"
              alt={`${schoolName} crest`}
              className="h-11 w-11 shrink-0 object-contain"
            />
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-amber-300">
                Student Portal
              </p>
              <h1 className="text-base font-bold text-white sm:text-lg">
                {schoolName}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/"
              className="rounded-xl border border-white/15 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
            >
              School Home
            </Link>
            <Link
              href="/student/change-password"
              className="rounded-xl border border-white/15 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
            >
              Change Password
            </Link>
            <form action={signOutAction}>
              <button
                type="submit"
                className="rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300"
              >
                Sign Out
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        {/* Student Identity Banner */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
            <div className="flex items-start gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#0b1930] text-xl font-extrabold text-amber-300">
                {student.name.slice(0, 1).toUpperCase()}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-2xl font-bold text-slate-900">
                    {student.name}
                  </h2>
                  <span className="rounded-full bg-amber-100 px-3 py-0.5 text-xs font-bold text-amber-900">
                    {classLabel}
                    {student.section ? ` · Sec ${student.section}` : ""}
                  </span>
                  <span className="rounded-full bg-sky-100 px-3 py-0.5 text-xs font-bold text-sky-900">
                    {student.academicYear}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600">
                  <span>
                    <strong>Email:</strong> {student.email}
                  </span>
                  <span>
                    <strong>Login ID:</strong> {student.loginId}
                  </span>
                  {student.idCardNumber && (
                    <span>
                      <strong>ID Card No.:</strong> {student.idCardNumber}
                    </span>
                  )}
                  {student.rollNumber && (
                    <span>
                      <strong>Roll No.:</strong> {student.rollNumber}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center sm:gap-3">
              <div className="rounded-xl bg-slate-50 px-3 py-2.5 ring-1 ring-slate-200">
                <p className="text-lg font-extrabold text-slate-900">
                  {displayedResults.length}
                </p>
                <p className="text-[11px] font-medium text-slate-500">
                  Results
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 px-3 py-2.5 ring-1 ring-slate-200">
                <p className="text-lg font-extrabold text-slate-900">
                  {initialBooks.length}
                </p>
                <p className="text-[11px] font-medium text-slate-500">
                  Books
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 px-3 py-2.5 ring-1 ring-slate-200">
                <p className="text-lg font-extrabold text-slate-900">
                  {initialNotices.length}
                </p>
                <p className="text-[11px] font-medium text-slate-500">
                  Notices
                </p>
              </div>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="mt-6 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
            {(
              [
                ["overview", "Overview"],
                ["results", `Exam Results (${displayedResults.length})`],
                ["books", `Class Book List (${initialBooks.length})`],
                ["notices", `Notices & Events`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
                  activeTab === key
                    ? "bg-[#0b1930] text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </section>

        {/* Overview Tab */}
        {activeTab === "overview" && (
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-lg font-bold text-slate-900">
                  Student Profile Details
                </h3>
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                  Active
                </span>
              </div>
              <dl className="mt-4 divide-y divide-slate-100 text-sm">
                {[
                  ["Full Name", student.name],
                  ["Class & Section", `${classLabel}${student.section ? ` (${student.section})` : ""}`],
                  ["Academic Year", student.academicYear],
                  ["Student Email ID", student.email],
                  ["Login ID", student.loginId],
                  ["ID Card Number", student.idCardNumber || "Not assigned"],
                  ["Roll Number", student.rollNumber || "Not assigned"],
                  ["Phone", student.phone || "Not provided"],
                ].map(([label, val]) => (
                  <div
                    key={label}
                    className="flex items-center justify-between gap-4 py-2.5"
                  >
                    <dt className="text-slate-500">{label}</dt>
                    <dd className="text-right font-semibold text-slate-900">
                      {val}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-lg font-bold text-slate-900">
                  Latest School Notices
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveTab("notices")}
                  className="text-xs font-bold text-amber-700 hover:underline"
                >
                  View all →
                </button>
              </div>
              {initialNotices.length === 0 ? (
                <p className="mt-4 text-sm text-slate-500">
                  No published notices yet.
                </p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {initialNotices.slice(0, 4).map((notice) => (
                    <li
                      key={notice.id}
                      className="rounded-xl border border-slate-100 bg-slate-50 p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold text-slate-900">
                          {notice.title}
                        </p>
                        <span className="shrink-0 text-xs text-slate-500">
                          {notice.date}
                        </span>
                      </div>
                      {notice.description && (
                        <p className="mt-1 line-clamp-2 text-xs text-slate-600">
                          {notice.description}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}

        {/* Exam Results Tab */}
        {(activeTab === "results" || activeTab === "overview") && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Examination Results ({classLabel} · {student.academicYear})
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  {student.rollNumber
                    ? `Showing published results for Roll No. ${student.rollNumber}.`
                    : "Enter your Roll Number below to view published marksheets for your class."}
                </p>
              </div>
              <Link
                href="/results"
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Open Public Result Lookup ↗
              </Link>
            </div>

            {availableExams.length > 0 && (
              <form
                onSubmit={handleQuickResultLookup}
                className="mt-4 flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4"
              >
                <label className="min-w-48 flex-1 text-xs font-semibold text-slate-700">
                  Examination
                  <select
                    value={lookupExamKey}
                    onChange={(event) => setLookupExamKey(event.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal"
                  >
                    {availableExams.map((exam) => (
                      <option
                        key={exam.examinationKey}
                        value={exam.examinationKey}
                      >
                        {exam.examinationName}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="min-w-36 flex-1 text-xs font-semibold text-slate-700">
                  Roll Number
                  <input
                    type="text"
                    value={lookupRoll}
                    onChange={(event) => setLookupRoll(event.target.value)}
                    placeholder="Enter Roll No."
                    required
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal"
                  />
                </label>
                <button
                  type="submit"
                  disabled={lookupLoading}
                  className="rounded-lg bg-[#0b1930] px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {lookupLoading ? "Checking..." : "View Marksheet"}
                </button>
              </form>
            )}

            {lookupError && (
              <p className="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
                {lookupError}
              </p>
            )}

            {displayedResults.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
                No published examination marksheets matched yet.
              </div>
            ) : (
              <div className="mt-5 space-y-5">
                {displayedResults.map((res) => (
                  <article
                    key={`${res.examinationKey}-${res.rollNumber}`}
                    className="rounded-xl border border-slate-200 p-4 sm:p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                      <div>
                        <h4 className="font-bold text-slate-900">
                          {res.examinationName}
                        </h4>
                        <p className="text-xs text-slate-500">
                          {res.studentName} · Roll No. {res.rollNumber} ·{" "}
                          {classLabel} ({res.academicYear})
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold ${
                          res.resultStatus === "Pass"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {res.resultStatus} · {res.percentage}%{" "}
                        {res.finalGrade ? `(${res.finalGrade})` : ""}
                      </span>
                    </div>

                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                          <tr>
                            <th className="px-3 py-2">Subject</th>
                            <th className="px-3 py-2">Marks Obtained</th>
                            <th className="px-3 py-2">Max Marks</th>
                            <th className="px-3 py-2">Grade</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {res.subjects.map((sub, idx) => (
                            <tr key={`${sub.subject}-${idx}`}>
                              <td className="px-3 py-2 font-medium text-slate-800">
                                {sub.subject}
                              </td>
                              <td className="px-3 py-2">{sub.marksObtained}</td>
                              <td className="px-3 py-2">{sub.maxMarks}</td>
                              <td className="px-3 py-2">{sub.grade || "—"}</td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot className="bg-slate-50 font-bold text-slate-900">
                          <tr>
                            <td className="px-3 py-2">Total</td>
                            <td className="px-3 py-2">{res.totalMarks}</td>
                            <td className="px-3 py-2">{res.maximumMarks}</td>
                            <td className="px-3 py-2">
                              {res.finalGrade || `${res.percentage}%`}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Book List Tab */}
        {(activeTab === "books" || activeTab === "overview") && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h3 className="text-lg font-bold text-slate-900">
              Book List ({classLabel})
            </h3>
            {initialBooks.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">
                No published books found for {classLabel}.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Subject</th>
                      <th className="px-4 py-3">Book Title</th>
                      <th className="px-4 py-3">Author</th>
                      <th className="px-4 py-3">Publisher</th>
                      <th className="px-4 py-3">Year</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {initialBooks.map((book) => (
                      <tr key={book.id}>
                        <td className="px-4 py-3 font-semibold text-slate-900">
                          {book.subject || "—"}
                        </td>
                        <td className="px-4 py-3">{book.title}</td>
                        <td className="px-4 py-3 text-slate-600">
                          {book.author || "—"}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {book.publisher || "—"}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {book.academicYear || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* Notices & Events Tab */}
        {activeTab === "notices" && (
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h3 className="text-lg font-bold text-slate-900">
                School Notices
              </h3>
              {initialNotices.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">
                  No published notices.
                </p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {initialNotices.map((notice) => (
                    <li
                      key={notice.id}
                      className="rounded-xl border border-slate-200 p-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <p className="font-bold text-slate-900">
                          {notice.title}
                        </p>
                        <span className="shrink-0 text-xs text-slate-500">
                          {notice.date}
                        </span>
                      </div>
                      {notice.description && (
                        <p className="mt-1.5 text-sm text-slate-600">
                          {notice.description}
                        </p>
                      )}
                      {notice.pdfUrl && (
                        <a
                          href={notice.pdfUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-2 inline-block text-xs font-bold text-amber-700 hover:underline"
                        >
                          Open Attachment ↗
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h3 className="text-lg font-bold text-slate-900">
                School Events
              </h3>
              {initialEvents.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">
                  No upcoming or recent events published.
                </p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {initialEvents.map((event) => (
                    <li
                      key={event.id}
                      className="rounded-xl border border-slate-200 p-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <p className="font-bold text-slate-900">
                          {event.title}
                        </p>
                        <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                          {event.status}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {event.eventDate}
                        {event.venue ? ` · ${event.venue}` : ""}
                      </p>
                      {event.description && (
                        <p className="mt-1.5 text-sm text-slate-600">
                          {event.description}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
