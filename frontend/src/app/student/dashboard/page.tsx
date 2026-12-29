import { redirect } from "next/navigation";
import { destroyStudentSession, getCurrentStudent } from "@/lib/student-auth";
import { loadStudentDashboardPayload } from "@/lib/student-dashboard-data";
import { StudentDashboardClient } from "@/components/student-dashboard-client";

export const dynamic = "force-dynamic";

export default async function StudentDashboardPage() {
  const student = await getCurrentStudent();
  if (!student) {
    redirect("/student/login");
  }
  if (student.mustChangePassword) {
    redirect("/student/change-password");
  }

  async function signOut() {
    "use server";
    await destroyStudentSession();
    redirect("/student/login");
  }

  const payload = await loadStudentDashboardPayload(student);

  return (
    <StudentDashboardClient
      student={payload.student}
      schoolName={payload.schoolName}
      initialResults={payload.initialResults}
      availableExams={payload.availableExams}
      initialBooks={payload.initialBooks}
      initialNotices={payload.initialNotices}
      initialEvents={payload.initialEvents}
      signOutAction={signOut}
    />
  );
}
