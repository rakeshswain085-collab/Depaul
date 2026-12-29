import "server-only";

import { query } from "@/lib/database";
import type { CurrentStudent } from "@/lib/student-auth";
import { getWebsiteSettings } from "@/lib/website-settings";

export type StudentDashboardPayload = {
  student: CurrentStudent;
  schoolName: string;
  initialResults: Array<{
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
  }>;
  availableExams: Array<{ examinationKey: string; examinationName: string }>;
  initialBooks: Array<{
    id: string;
    title: string;
    author: string;
    subject: string;
    className: string;
    publisher: string;
    academicYear: string;
    price: number | null;
  }>;
  initialNotices: Array<{
    id: string;
    title: string;
    description: string;
    date: string;
    pdfUrl: string;
    isLatest: boolean;
  }>;
  initialEvents: Array<{
    id: string;
    title: string;
    description: string;
    eventDate: string;
    venue: string;
    status: string;
  }>;
};

export async function loadStudentDashboardPayload(
  student: CurrentStudent,
): Promise<StudentDashboardPayload> {
  const [
    settings,
    examsRes,
    resultsRes,
    booksRes,
    noticesRes,
    eventsRes,
  ] = await Promise.all([
    getWebsiteSettings(),
    query<{ examinationKey: string; examinationName: string }>(
      `select distinct on (examination_key)
              examination_key as "examinationKey",
              examination_name as "examinationName"
       from school_exam_results
       where academic_year = $1
         and class_name = $2
         and published = true
       order by examination_key, created_at desc`,
      [student.academicYear, student.className],
    ).catch(() => ({ rows: [] })),
    student.rollNumber
      ? query<{
          academicYear: string;
          className: string;
          examinationKey: string;
          examinationName: string;
          examinationDate: Date | string | null;
          serialNumber: string;
          rollNumber: string;
          studentName: string;
          subjects: StudentDashboardPayload["initialResults"][number]["subjects"];
          totalMarks: number | string;
          maximumMarks: number | string;
          percentage: number | string;
          finalGrade: string;
          resultStatus: string;
          publishedAt: Date | string | null;
        }>(
          `select academic_year as "academicYear",
                  class_name as "className",
                  examination_key as "examinationKey",
                  examination_name as "examinationName",
                  examination_date as "examinationDate",
                  coalesce(serial_number, '') as "serialNumber",
                  roll_number as "rollNumber",
                  student_name as "studentName",
                  subjects,
                  total_marks as "totalMarks",
                  maximum_marks as "maximumMarks",
                  percentage,
                  coalesce(final_grade, '') as "finalGrade",
                  result_status as "resultStatus",
                  published_at as "publishedAt"
           from school_exam_results
           where academic_year = $1
             and class_name = $2
             and lower(roll_number) = lower($3) and lower(trim(student_name)) = lower(trim($4))
             and published = true
           order by updated_at desc`,
          [student.academicYear, student.className, student.rollNumber,student.name],
        ).catch(() => ({ rows: [] }))
      : Promise.resolve({ rows: [] }),
    query<{
      id: string;
      title: string;
      author: string;
      subject: string;
      className: string;
      publisher: string;
      academicYear: string;
      price: number | string | null;
    }>(
      `select id, title, author, subject, class_name as "className",
              publisher, academic_year as "academicYear", price
       from school_books
       where published = true
         and class_name = $1
       order by case when academic_year = $2 then 0 else 1 end, subject, title
       limit 100`,
      [student.className, student.academicYear],
    ).catch(() => ({ rows: [] })),
    query<{
      id: string;
      title: string;
      description: string;
      date: string;
      pdfUrl: string;
      isLatest: boolean;
    }>(
      `select id, title, description, notice_date as date,
              pdf_url as "pdfUrl", is_latest as "isLatest"
       from notices
       where published = true
       order by is_latest desc, notice_date desc, created_at desc
       limit 10`,
    ).catch(() => ({ rows: [] })),
    query<{
      id: string;
      title: string;
      description: string;
      eventDate: string;
      venue: string;
      status: string;
    }>(
      `select id, title, description, event_date::text as "eventDate",
              venue, status
       from school_events
       where published = true
       order by case when status = 'Upcoming' then 0 else 1 end, event_date desc
       limit 8`,
    ).catch(() => ({ rows: [] })),
  ]);

  return {
    student,
    schoolName: settings.schoolName,
    initialResults: resultsRes.rows.map((row) => ({
      ...row,
      examinationDate: row.examinationDate
        ? new Date(row.examinationDate).toISOString().slice(0, 10)
        : null,
      subjects: Array.isArray(row.subjects) ? row.subjects : [],
      publishedAt: row.publishedAt
        ? new Date(row.publishedAt).toISOString()
        : null,
    })),
    availableExams: examsRes.rows,
    initialBooks: booksRes.rows.map((row) => ({
      ...row,
      price: row.price == null ? null : Number(row.price),
    })),
    initialNotices: noticesRes.rows,
    initialEvents: eventsRes.rows,
  };
}
