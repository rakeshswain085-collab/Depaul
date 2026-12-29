import { redirect } from "next/navigation";
import type { QueryResultRow } from "pg";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { getCurrentAdmin } from "@/lib/auth";
import { query } from "@/lib/database";
import { compareSchoolClasses } from "@/lib/school-classes";
import BookListManager, { type Book } from "./book-list-manager";

export const dynamic = "force-dynamic";

type BookRow = QueryResultRow & {
  id: string;
  title: string;
  author: string;
  subject: string;
  className: string;
  publisher: string;
  academicYear: string;
  price: number | string | null;
  published: boolean;
};

export default async function BookListAdminPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  if (admin.mustChangePassword) redirect("/admin/change-password");
  if (!hasAdminPermission(admin, "book-list")) redirect("/admin/dashboard");

  let initialBooks: Book[] | undefined;
  let initialError = "";

  try {
    const { rows } = await query<BookRow>(
      `select id, title, author, subject,
              class_name as "className", publisher,
              academic_year as "academicYear", price, published
       from books
       order by academic_year desc, title asc`,
    );
    initialBooks = rows
      .sort(
        (a, b) =>
          b.academicYear.localeCompare(a.academicYear) ||
          compareSchoolClasses(a.className, b.className) ||
          a.subject.localeCompare(b.subject) ||
          a.title.localeCompare(b.title),
      )
      .map((book) => ({
        _id: String(book.id),
        title: book.title,
        author: book.author,
        subject: book.subject,
        className: book.className,
        publisher: book.publisher,
        academicYear: book.academicYear,
        price: book.price == null ? null : Number(book.price),
        published: book.published,
      }));
  } catch (error) {
    console.error("Admin book-list SSR load error:", error);
    initialError = "Unable to load books.";
  }

  return (
    <BookListManager
      initialBooks={initialBooks}
      initialError={initialError}
    />
  );
}
