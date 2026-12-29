import { redirect } from "next/navigation";
import { destroyStudentSession, getCurrentStudent } from "@/lib/student-auth";
import { StudentChangePasswordForm } from "@/components/student-change-password-form";

export const dynamic = "force-dynamic";

export default async function StudentChangePasswordPage() {
  const student = await getCurrentStudent();
  if (!student) {
    redirect("/student/login");
  }

  async function signOut() {
    "use server";
    await destroyStudentSession();
    redirect("/student/login");
  }

  return (
    <StudentChangePasswordForm student={student} signOutAction={signOut} />
  );
}
