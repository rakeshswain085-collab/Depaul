import { PublicBookList } from "@/components/public-book-list";

export const dynamic = "force-dynamic";

export default function BookListPage() {
  return (
    <main className="min-h-screen bg-slate-50">
      <section className="bg-slate-950 px-4 py-8 text-white sm:px-6 sm:py-14 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-amber-300 sm:text-xs">Student resources</p>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:mt-3 sm:text-4xl lg:text-5xl">School Book List</h1>
          <p className="mt-2.5 max-w-2xl text-xs leading-relaxed text-slate-300 sm:mt-4 sm:text-base sm:leading-7">
            Find the recommended books for your class and academic year. Use the filters to locate a subject or title.
          </p>
        </div>
      </section>
      <section className="mx-auto max-w-7xl px-3.5 py-7 sm:px-6 sm:py-12 lg:px-8">
        <PublicBookList />
      </section>
    </main>
  );
}
