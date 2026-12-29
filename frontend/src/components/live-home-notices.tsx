"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Reveal3D, TiltCard3D } from "@/components/motion-3d";
import { useWebsiteSettings } from "@/components/website-settings-provider";

type Notice = {
  _id: string;
  title: string;
  description: string;
  date: string;
  pdfUrl?: string;
  published: boolean;
  isLatest?: boolean;
  createdAt?: string;
  updatedAt?: string;
};

type NoticeApiResponse = {
  success: boolean;
  notices: Notice[];
};

function getTimestamp(notice: Notice): number {
  const dateValue = new Date(notice.date).getTime();

  if (Number.isFinite(dateValue)) {
    return dateValue;
  }

  const createdValue = notice.createdAt
    ? new Date(notice.createdAt).getTime()
    : 0;

  return Number.isFinite(createdValue) ? createdValue : 0;
}

function sortByDate(a: Notice, b: Notice): number {
  return (
    getTimestamp(b) - getTimestamp(a) ||
    new Date(b.createdAt ?? 0).getTime() -
      new Date(a.createdAt ?? 0).getTime()
  );
}

function formatDate(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function LiveHomeNotices() {
  const settings = useWebsiteSettings();
  const [notices, setNotices] = useState<Notice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const loadNotices = useCallback(async () => {
    try {
      const response = await fetch("/api/notices", {
        method: "GET",
        cache: "no-store",
        headers: {
          Accept: "application/json",
        },
      });

      if (!response.ok) {
        throw new Error(`Failed to load notices: ${response.status}`);
      }

      const data: NoticeApiResponse = await response.json();

      if (!data.success || !Array.isArray(data.notices)) {
        throw new Error("Invalid notices API response.");
      }

      const publishedNotices = data.notices
        .filter((notice) => notice.published === true)
        .sort(sortByDate);

      setNotices(publishedNotices);
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(loadNotices);
  }, [loadNotices]);

  const latestNotices = notices.filter((notice) => notice.isLatest === true).slice(0, 4);
  const regularNotices = notices.filter((notice) => notice.isLatest !== true).slice(0, 6);

  function renderNotice(notice: Notice, isLatest: boolean, index: number) {
    return (
      <Reveal3D
        key={notice._id}
        delay={(index % 3) * 0.06}
        className="w-[84%] shrink-0 snap-start md:w-auto"
      >
        <TiltCard3D maxTilt={4} className="group/tilt h-full">
          <article
            className={`relative flex h-full flex-col overflow-hidden rounded-2xl border p-4 transition duration-300 hover:shadow-xl sm:p-6 ${
              isLatest
                ? "border-gold-300 bg-gold-50/70 shadow-sm hover:border-gold-400"
                : "border-slate-200 bg-white shadow-xs hover:border-navy-200"
            }`}
          >
            {isLatest && (
              <div className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-gold-400 via-gold-300 to-gold-500" />
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-500 sm:text-xs">
                {formatDate(notice.date)}
              </span>

              {isLatest && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-navy-900 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.14em] text-white shadow-xs sm:px-3 sm:py-1">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-gold-300 opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-gold-400" />
                  </span>
                  Latest
                </span>
              )}
            </div>

            <h3
              className={`mt-2.5 line-clamp-2 break-words text-base font-extrabold leading-snug sm:mt-4 sm:line-clamp-none sm:text-lg ${
                isLatest ? "text-navy-900" : "text-slate-800"
              }`}
            >
              {notice.title}
            </h3>

            <p className="mt-1.5 line-clamp-3 flex-1 whitespace-pre-line break-words text-xs leading-5 text-slate-600 sm:mt-2 sm:line-clamp-none sm:text-sm sm:leading-6">
              {notice.description}
            </p>

            {notice.pdfUrl && (
              <a
                href={notice.pdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="group/pdf mt-3 inline-flex items-center gap-2 text-xs font-bold text-navy-800 transition hover:text-gold-600 sm:mt-4 sm:text-sm"
              >
                <svg
                  aria-hidden="true"
                  className="h-4 w-4 transition-transform duration-300 group-hover/pdf:translate-y-0.5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 3v12m0 0 4-4m-4 4-4-4M5 17v3h14v-3"
                  />
                </svg>
                View Notice / PDF
              </a>
            )}
          </article>
        </TiltCard3D>
      </Reveal3D>
    );
  }

  return (
    <section
      id="latest-notice"
      className="bg-slate-50 px-3.5 py-7 sm:px-6 sm:py-14 lg:px-8 lg:py-18 xl:px-10 xl:py-22 2xl:px-12"
    >
      <div className="mx-auto w-full max-w-7xl xl:max-w-[1440px] 2xl:max-w-[1600px]">
        <div className="mb-5 flex flex-col gap-2 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-gold-50 px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.2em] text-gold-700 ring-1 ring-gold-200 sm:px-3.5 sm:py-1 sm:text-[11px]">
              {settings.schoolName}
            </p>

            <h2 className="mt-2 text-xl font-extrabold tracking-tight text-navy-900 sm:mt-3 sm:text-4xl">
              Latest Notices
            </h2>

            <div className="mt-2.5 h-1 w-14 rounded-full bg-gradient-to-r from-gold-400 to-gold-500 sm:mt-3.5 sm:w-16" />
          </div>

          <Link
            href="/notices"
            className="inline-flex items-center gap-2 text-xs font-bold text-navy-800 transition hover:text-gold-600 sm:text-sm"
          >
            View All Notices <span aria-hidden="true">→</span>
          </Link>
        </div>

        {loading ? (
          <div className="animate-pulse rounded-2xl border border-slate-200 bg-white p-6">
            <div className="h-5 w-48 rounded bg-slate-200" />
            <div className="mt-4 h-4 w-3/4 rounded bg-slate-100" />
          </div>
        ) : error && notices.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center">
            <p className="text-sm text-slate-600">
              Notices could not be loaded right now.
            </p>

            <button
              type="button"
              onClick={() => {
                setLoading(true);
                void loadNotices();
              }}
              className="mt-4 rounded-xl bg-navy-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-navy-900"
            >
              Try Again
            </button>
          </div>
        ) : notices.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
            <p className="font-semibold text-slate-700">
              No published notices available.
            </p>
          </div>
        ) : (
          <>
            {latestNotices.length > 0 && (
              <div>
                <div className="mb-3 flex items-center gap-2.5 sm:mb-4 sm:gap-3">
                  <span className="h-5 w-1 rounded-full bg-gold-400 sm:h-6" />
                  <h3 className="text-sm font-extrabold text-navy-900 sm:text-lg">
                    Important & Latest
                  </h3>
                  <span className="rounded-full bg-gold-100 px-2 py-0.5 text-[11px] font-bold text-gold-700 sm:px-2.5 sm:py-1 sm:text-xs">
                    {latestNotices.length}
                  </span>
                </div>

                <div className="-mx-3.5 flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain px-3.5 pb-2 md:mx-0 md:grid md:grid-cols-2 md:gap-4 md:overflow-visible md:px-0 md:pb-0">
                  {latestNotices.map((notice, index) =>
                    renderNotice(notice, true, index)
                  )}
                </div>
              </div>
            )}

            {regularNotices.length > 0 && (
              <div className={latestNotices.length > 0 ? "mt-6 sm:mt-10" : ""}>
                <h3 className="mb-3 text-sm font-extrabold text-navy-900 sm:mb-4 sm:text-lg">
                  Previous Notices
                </h3>

                <div className="-mx-3.5 flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain px-3.5 pb-2 md:mx-0 md:grid md:grid-cols-2 md:gap-4 md:overflow-visible md:px-0 md:pb-0 lg:grid-cols-3">
                  {regularNotices.map((notice, index) =>
                    renderNotice(notice, false, index)
                  )}
                </div>
              </div>
            )}
          </>
        )}

        <div className="mt-5 text-center sm:mt-8">
          <Link
            href="/notices"
            className="inline-flex items-center justify-center rounded-xl border border-navy-800 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-navy-800 transition hover:bg-navy-800 hover:text-white sm:px-6 sm:py-3 sm:text-sm"
          >
            View All Notices <span className="ml-2">→</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
