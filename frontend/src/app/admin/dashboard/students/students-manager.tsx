"use client";

import { useMemo, useState, type FormEvent } from "react";
import { copyTextCrossBrowser } from "@/lib/browser-compat";
import { compareSchoolClasses, SCHOOL_CLASSES } from "@/lib/school-classes";
import {
  DEFAULT_ACADEMIC_YEARS,
  normalizeAcademicYear,
  normalizeStudentClassName,
} from "@/lib/student-portal-shared";

export type StudentItem = {
  id: string;
  name: string;
  email: string;
  loginId: string;
  idCardNumber: string;
  className: string;
  academicYear: string;
  section: string;
  rollNumber: string;
  phone: string;
  isActive: boolean;
  mustChangePassword: boolean;
  passwordChangedAt: string | null;
  lastLoginAt: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

export type GeneratedCredentialItem = {
  id: string;
  name: string;
  email: string;
  loginId: string;
  idCardNumber: string;
  className: string;
  academicYear: string;
  section: string;
  rollNumber: string;
  temporaryPassword: string;
  mustChangePassword: boolean;
};

type GeneratorTab = "excel" | "single" | "batch";

type BatchRow = {
  key: string;
  name: string;
  idCardNumber: string;
  rollNumber: string;
  section: string;
  email: string;
  password: string;
};

type ExcelPreviewRow = {
  name: string;
  email?: string;
  loginId?: string;
  idCardNumber?: string;
  className: string;
  academicYear: string;
  section?: string;
  rollNumber?: string;
  phone?: string;
  rowLabel?: string;
};

const inputClass =
  "mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-100";

function formatClassLabel(className: string): string {
  const found = SCHOOL_CLASSES.find((item) => item.value === className);
  return found ? found.label : className;
}

function formatDateTime(value: string | null): string {
  if (!value) return "Never";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Never";
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function makeEmptyBatchRows(count: number, seedPrefix: number): BatchRow[] {
  return Array.from({ length: count }, (_, idx) => ({
    key: `batch-${seedPrefix}-${idx}`,
    name: "",
    idCardNumber: "",
    rollNumber: "",
    section: "",
    email: "",
    password: "",
  }));
}

function mergeStudentLists(
  existing: StudentItem[],
  incoming: StudentItem[],
): StudentItem[] {
  const map = new Map(existing.map((item) => [item.id, item]));
  for (const item of incoming) {
    map.set(item.id, item);
  }
  return Array.from(map.values()).sort((a, b) => {
    const yearCmp = b.academicYear.localeCompare(a.academicYear);
    if (yearCmp !== 0) return yearCmp;
    const classCmp = compareSchoolClasses(a.className, b.className);
    if (classCmp !== 0) return classCmp;
    return a.name.localeCompare(b.name);
  });
}

export default function StudentsManager({
  initialStudents,
  initialEmailDomain,
  initialError = "",
}: {
  initialStudents: StudentItem[];
  initialEmailDomain: string;
  initialError?: string;
}) {
  const [students, setStudents] = useState<StudentItem[]>(initialStudents);
  const [activeTab, setActiveTab] = useState<GeneratorTab>("excel");

  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState(initialError);
  const [busy, setBusy] = useState(false);

  // Shared defaults
  const [emailDomain, setEmailDomain] = useState(
    initialEmailDomain || "student.school.local",
  );
  const [passwordLength, setPasswordLength] = useState(8);
  const [mustChangePassword, setMustChangePassword] = useState(true);

  // Generated credentials drawer
  const [generatedCredentials, setGeneratedCredentials] = useState<
    GeneratedCredentialItem[]
  >([]);
  const [generatedHeadline, setGeneratedHeadline] = useState("");
  const [skippedErrors, setSkippedErrors] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [copiedBanner, setCopiedBanner] = useState(false);

  // Tab 1: Excel / CSV upload state
  const [excelFile, setExcelFile] = useState<File | null>(null);
  const [excelFallbackYear, setExcelFallbackYear] = useState<string>(
    DEFAULT_ACADEMIC_YEARS[0],
  );
  const [excelCustomYear, setExcelCustomYear] = useState("");
  const [excelFallbackClass, setExcelFallbackClass] = useState<string>("");
  const [excelPreviewRows, setExcelPreviewRows] = useState<ExcelPreviewRow[]>(
    [],
  );
  const [excelPreviewTotal, setExcelPreviewTotal] = useState(0);

  // Tab 2: Single student generate state
  const [singleYear, setSingleYear] = useState<string>(
    DEFAULT_ACADEMIC_YEARS[0],
  );
  const [singleCustomYear, setSingleCustomYear] = useState("");
  const [singleClass, setSingleClass] = useState<string>("1");
  const [singleName, setSingleName] = useState("");
  const [singleIdCard, setSingleIdCard] = useState("");
  const [singleRoll, setSingleRoll] = useState("");
  const [singleSection, setSingleSection] = useState("");
  const [singlePhone, setSinglePhone] = useState("");
  const [singleEmail, setSingleEmail] = useState("");
  const [singleLoginId, setSingleLoginId] = useState("");
  const [singlePassword, setSinglePassword] = useState("");

  // Tab 3: Batch multi-generate state
  const [batchYear, setBatchYear] = useState<string>(
    DEFAULT_ACADEMIC_YEARS[0],
  );
  const [batchCustomYear, setBatchCustomYear] = useState("");
  const [batchClass, setBatchClass] = useState<string>("1");
  const [batchDefaultSection, setBatchDefaultSection] = useState("");
  const [batchPasteText, setBatchPasteText] = useState("");
  const [batchSeed, setBatchSeed] = useState(1);
  const [batchRows, setBatchRows] = useState<BatchRow[]>(() =>
    makeEmptyBatchRows(5, 0),
  );

  // Directory filters & selection
  const [filterYear, setFilterYear] = useState("all");
  const [filterClass, setFilterClass] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  // Edit modal
  const [editingStudent, setEditingStudent] = useState<StudentItem | null>(
    null,
  );
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editLoginId, setEditLoginId] = useState("");
  const [editIdCard, setEditIdCard] = useState("");
  const [editClass, setEditClass] = useState("1");
  const [editYear, setEditYear] = useState<string>(DEFAULT_ACADEMIC_YEARS[0]);
  const [editSection, setEditSection] = useState("");
  const [editRoll, setEditRoll] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editIsActive, setEditIsActive] = useState(true);

  const availableYears = useMemo(() => {
    const set = new Set<string>(DEFAULT_ACADEMIC_YEARS);
    for (const s of students) {
      if (s.academicYear) set.add(s.academicYear);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [students]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((s) => {
      if (filterYear !== "all" && s.academicYear !== filterYear) return false;
      if (filterClass !== "all" && s.className !== filterClass) return false;
      if (filterStatus === "active" && !s.isActive) return false;
      if (filterStatus === "locked" && s.isActive) return false;
      if (filterStatus === "temp_password" && !s.mustChangePassword)
        return false;

      if (q) {
        const haystack = [
          s.name,
          s.email,
          s.loginId,
          s.idCardNumber,
          s.rollNumber,
          s.section,
          s.phone,
          s.className,
          s.academicYear,
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [students, filterYear, filterClass, filterStatus, searchQuery]);

  const stats = useMemo(() => {
    let active = 0;
    let tempPending = 0;
    let withIdCard = 0;
    for (const s of students) {
      if (s.isActive) active += 1;
      if (s.mustChangePassword) tempPending += 1;
      if (s.idCardNumber) withIdCard += 1;
    }
    return {
      total: students.length,
      active,
      tempPending,
      withIdCard,
    };
  }, [students]);

  const allFilteredSelected =
    filteredStudents.length > 0 &&
    filteredStudents.every((s) => selectedIds.includes(s.id));

  function clearFeedback() {
    setStatusMessage("");
    setErrorMessage("");
    setCopiedBanner(false);
  }

  function resolveEffectiveYear(selected: string, custom: string): string {
    if (selected === "__custom__") {
      return normalizeAcademicYear(custom);
    }
    return selected;
  }

  async function handleRefreshList() {
    setRefreshing(true);
    setErrorMessage("");
    try {
      const response = await fetch("/api/admin/students", {
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Unable to refresh student accounts.");
      }
      setStudents(data.students ?? []);
      setSelectedIds([]);
      setStatusMessage("Student list refreshed.");
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Unable to refresh list.",
      );
    } finally {
      setRefreshing(false);
    }
  }

  async function handleDownloadSampleExcel() {
    const XLSX = await import("xlsx");
    const sampleRows = [
      {
        "Student Name": "Aarav Sharma",
        "ID Card Number": "ID-2026-001",
        Class: "10",
        "Academic Year": "2026-27",
        "Roll Number": "101",
        Section: "A",
        "Email ID": "",
        Phone: "9876543210",
        Password: "",
      },
      {
        "Student Name": "Ananya Patel",
        "ID Card Number": "",
        Class: "10",
        "Academic Year": "2026-27",
        "Roll Number": "102",
        Section: "A",
        "Email ID": "",
        Phone: "",
        Password: "",
      },
      {
        "Student Name": "Rohan Das",
        "ID Card Number": "ID-2026-003",
        Class: "9",
        "Academic Year": "2026-27",
        "Roll Number": "014",
        Section: "B",
        "Email ID": "rohan.das@student.school.local",
        Phone: "",
        Password: "",
      },
    ];
    const sheet = XLSX.utils.json_to_sheet(sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, "Students");
    XLSX.writeFile(wb, "student-login-import-template.xlsx");
  }

  async function handleDownloadCredentialsExcel() {
    if (generatedCredentials.length === 0) return;
    const XLSX = await import("xlsx");
    const rows = generatedCredentials.map((item, idx) => ({
      "S.No": idx + 1,
      "Student Name": item.name,
      Class: formatClassLabel(item.className),
      "Academic Year": item.academicYear,
      Section: item.section || "-",
      "Roll Number": item.rollNumber || "-",
      "ID Card Number": item.idCardNumber || "-",
      "Email ID": item.email,
      "Login ID": item.loginId,
      "Temporary Password": item.temporaryPassword,
      "Change On First Login": item.mustChangePassword ? "Yes" : "No",
    }));
    const sheet = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, "Student Credentials");
    XLSX.writeFile(
      wb,
      `student-credentials-${new Date().toISOString().slice(0, 10)}.xlsx`,
    );
  }

  function handleDownloadCredentialsCsv() {
    if (generatedCredentials.length === 0) return;
    const headers = [
      "Student Name",
      "Class",
      "Academic Year",
      "Section",
      "Roll Number",
      "ID Card Number",
      "Email ID",
      "Login ID",
      "Temporary Password",
    ];
    const escapeCell = (val: string) =>
      `"${String(val ?? "").replace(/"/g, '""')}"`;
    const lines = [
      headers.map(escapeCell).join(","),
      ...generatedCredentials.map((item) =>
        [
          item.name,
          formatClassLabel(item.className),
          item.academicYear,
          item.section || "",
          item.rollNumber || "",
          item.idCardNumber || "",
          item.email,
          item.loginId,
          item.temporaryPassword,
        ]
          .map(escapeCell)
          .join(","),
      ),
    ];
    const blob = new Blob([lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `student-credentials-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleCopyAllCredentials() {
    if (generatedCredentials.length === 0) return;
    const text = generatedCredentials
      .map(
        (c, i) =>
          `${i + 1}. ${c.name} (${formatClassLabel(c.className)} · ${c.academicYear})${
            c.idCardNumber ? ` | ID Card: ${c.idCardNumber}` : ""
          } | Email: ${c.email} | Login ID: ${c.loginId} | Temp Password: ${c.temporaryPassword}`,
      )
      .join("\n");
    const ok = await copyTextCrossBrowser(text);
    setCopiedBanner(ok);
  }

  async function handleExcelAction(previewOnly: boolean) {
    clearFeedback();
    if (!excelFile) {
      setErrorMessage("Please select an Excel (.xlsx / .xls) or CSV file first.");
      return;
    }

    const effectiveYear = resolveEffectiveYear(
      excelFallbackYear,
      excelCustomYear,
    );

    setBusy(true);
    try {
      const formData = new FormData();
      formData.append("file", excelFile);
      formData.append("className", excelFallbackClass);
      formData.append("academicYear", effectiveYear);
      formData.append("emailDomain", emailDomain);
      formData.append("passwordLength", String(passwordLength));
      formData.append("mustChangePassword", String(mustChangePassword));
      formData.append("previewOnly", String(previewOnly));

      const response = await fetch("/api/admin/students/import", {
        method: "POST",
        body: formData,
      });
      const data = await response.json();

      if (!response.ok || !data.success) {
        setSkippedErrors(data.skippedErrors ?? []);
        setWarnings(data.warnings ?? []);
        throw new Error(
          data.error || "Unable to process the uploaded Excel file.",
        );
      }

      setWarnings(data.warnings ?? []);

      if (previewOnly) {
        setExcelPreviewRows(data.previewRows ?? []);
        setExcelPreviewTotal(data.totalRows ?? 0);
        setStatusMessage(
          data.message || `Detected ${data.totalRows} student row(s).`,
        );
        return;
      }

      setExcelPreviewRows([]);
      setExcelPreviewTotal(0);
      setStudents((prev) => mergeStudentLists(prev, data.students ?? []));
      setGeneratedCredentials(data.credentials ?? []);
      setGeneratedHeadline(
        `Generated ${data.importedCount ?? data.credentials?.length ?? 0} student login(s) from Excel`,
      );
      setSkippedErrors(data.skippedErrors ?? []);
      setStatusMessage(data.message || "Student logins generated from Excel.");
      setExcelFile(null);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Excel import failed.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleSingleGenerate(event: FormEvent) {
    event.preventDefault();
    clearFeedback();

    const effectiveYear = resolveEffectiveYear(singleYear, singleCustomYear);
    if (!singleName.trim()) {
      setErrorMessage("Student name is required.");
      return;
    }
    if (!singleClass) {
      setErrorMessage("Select a class.");
      return;
    }
    if (!effectiveYear) {
      setErrorMessage("Select or enter an academic year.");
      return;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/admin/students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: singleName.trim(),
          className: singleClass,
          academicYear: effectiveYear,
          idCardNumber: singleIdCard.trim(),
          rollNumber: singleRoll.trim(),
          section: singleSection.trim(),
          phone: singlePhone.trim(),
          email: singleEmail.trim(),
          loginId: singleLoginId.trim(),
          password: singlePassword.trim(),
          emailDomain,
          passwordLength,
          mustChangePassword,
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Unable to generate student login.");
      }

      setStudents((prev) => mergeStudentLists(prev, data.students ?? []));
      setGeneratedCredentials(data.credentials ?? []);
      setGeneratedHeadline(`Generated login for ${singleName.trim()}`);
      setSkippedErrors(data.skippedErrors ?? []);
      setWarnings([]);
      setStatusMessage(data.message || "Student login generated.");

      setSingleName("");
      setSingleIdCard("");
      setSingleRoll("");
      setSingleEmail("");
      setSingleLoginId("");
      setSinglePassword("");
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Unable to generate login.",
      );
    } finally {
      setBusy(false);
    }
  }

  function handleParseBatchLines() {
    clearFeedback();
    const rawLines = batchPasteText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    if (rawLines.length === 0) {
      setErrorMessage("Paste at least one student line to add rows.");
      return;
    }

    const nextSeed = batchSeed + 1;
    setBatchSeed(nextSeed);

    const parsed: BatchRow[] = rawLines.map((line, idx) => {
      const parts = line.includes("\t")
        ? line.split("\t").map((p) => p.trim())
        : line.split(",").map((p) => p.trim());

      return {
        key: `batch-${nextSeed}-${idx}`,
        name: parts[0] ?? "",
        idCardNumber: parts[1] ?? "",
        rollNumber: parts[2] ?? "",
        section: parts[3] ?? batchDefaultSection.trim(),
        email: parts[4] ?? "",
        password: parts[5] ?? "",
      };
    });

    setBatchRows((prev) => {
      const nonEmptyExisting = prev.filter(
        (r) =>
          r.name.trim() ||
          r.idCardNumber.trim() ||
          r.rollNumber.trim() ||
          r.email.trim(),
      );
      return [...nonEmptyExisting, ...parsed];
    });
    setBatchPasteText("");
    setStatusMessage(`Added ${parsed.length} row(s) to the batch table.`);
  }

  async function handleBatchGenerate() {
    clearFeedback();
    const effectiveYear = resolveEffectiveYear(batchYear, batchCustomYear);
    if (!batchClass) {
      setErrorMessage("Select a class for batch generation.");
      return;
    }
    if (!effectiveYear) {
      setErrorMessage("Select or enter an academic year.");
      return;
    }

    const populated = batchRows.filter((row) => row.name.trim().length > 0);
    if (populated.length === 0) {
      setErrorMessage(
        "Enter at least one student name in the batch table below.",
      );
      return;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/admin/students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          className: batchClass,
          academicYear: effectiveYear,
          emailDomain,
          passwordLength,
          mustChangePassword,
          students: populated.map((row) => ({
            name: row.name.trim(),
            idCardNumber: row.idCardNumber.trim(),
            rollNumber: row.rollNumber.trim(),
            section: row.section.trim() || batchDefaultSection.trim(),
            email: row.email.trim(),
            password: row.password.trim(),
          })),
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        setSkippedErrors(data.skippedErrors ?? []);
        throw new Error(
          data.error || "Unable to generate batch student logins.",
        );
      }

      setStudents((prev) => mergeStudentLists(prev, data.students ?? []));
      setGeneratedCredentials(data.credentials ?? []);
      setGeneratedHeadline(
        `Generated ${data.createdCount ?? data.credentials?.length ?? 0} login(s) for ${formatClassLabel(batchClass)} (${effectiveYear})`,
      );
      setSkippedErrors(data.skippedErrors ?? []);
      setWarnings([]);
      setStatusMessage(data.message || "Batch student logins generated.");

      const nextSeed = batchSeed + 1;
      setBatchSeed(nextSeed);
      setBatchRows(makeEmptyBatchRows(5, nextSeed));
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Batch generation failed.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleResetPasswordSingle(student: StudentItem) {
    clearFeedback();
    setBusy(true);
    try {
      const response = await fetch("/api/admin/students", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reset-password",
          id: student.id,
          mustChangePassword: true,
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Unable to reset password.");
      }
      if (data.student) {
        setStudents((prev) => mergeStudentLists(prev, [data.student]));
      }
      setGeneratedCredentials(data.credentials ?? []);
      setGeneratedHeadline(`Temporary password reset for ${student.name}`);
      setSkippedErrors([]);
      setStatusMessage(data.message || "Temporary password generated.");
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Unable to reset password.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleBulkResetPasswords() {
    if (selectedIds.length === 0) return;
    clearFeedback();
    setBusy(true);
    try {
      const response = await fetch("/api/admin/students", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "bulk-reset-password",
          ids: selectedIds,
          passwordLength,
          mustChangePassword: true,
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Unable to bulk reset passwords.");
      }
      setStudents((prev) => mergeStudentLists(prev, data.students ?? []));
      setGeneratedCredentials(data.credentials ?? []);
      setGeneratedHeadline(
        `Temporary passwords reset for ${data.credentials?.length ?? 0} selected student(s)`,
      );
      setSkippedErrors([]);
      setStatusMessage(data.message || "Temporary passwords generated.");
      setSelectedIds([]);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Bulk password reset failed.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleActive(ids: string[], isActive: boolean) {
    if (ids.length === 0) return;
    clearFeedback();
    setBusy(true);
    try {
      const response = await fetch("/api/admin/students", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "bulk-toggle-active",
          ids,
          isActive,
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Unable to update student status.");
      }
      setStudents((prev) => mergeStudentLists(prev, data.students ?? []));
      setStatusMessage(data.message || "Updated student status.");
      if (ids.length > 1) setSelectedIds([]);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Status update failed.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteStudents(ids: string[]) {
    if (ids.length === 0) return;
    const confirmed = window.confirm(
      ids.length === 1
        ? "Remove this student login permanently?"
        : `Remove ${ids.length} selected student logins permanently?`,
    );
    if (!confirmed) return;

    clearFeedback();
    setBusy(true);
    try {
      const response = await fetch("/api/admin/students", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Unable to delete student account(s).");
      }
      const deletedSet = new Set(ids);
      setStudents((prev) => prev.filter((s) => !deletedSet.has(s.id)));
      setSelectedIds((prev) => prev.filter((id) => !deletedSet.has(id)));
      setStatusMessage(data.message || "Student account(s) removed.");
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Unable to delete accounts.",
      );
    } finally {
      setBusy(false);
    }
  }

  function openEditModal(student: StudentItem) {
    setEditingStudent(student);
    setEditName(student.name);
    setEditEmail(student.email);
    setEditLoginId(student.loginId);
    setEditIdCard(student.idCardNumber);
    setEditClass(student.className);
    setEditYear(student.academicYear);
    setEditSection(student.section);
    setEditRoll(student.rollNumber);
    setEditPhone(student.phone);
    setEditIsActive(student.isActive);
  }

  async function handleSaveEdit(event: FormEvent) {
    event.preventDefault();
    if (!editingStudent) return;
    clearFeedback();
    setBusy(true);
    try {
      const response = await fetch("/api/admin/students", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingStudent.id,
          name: editName.trim(),
          email: editEmail.trim(),
          loginId: editLoginId.trim(),
          idCardNumber: editIdCard.trim(),
          className: normalizeStudentClassName(editClass),
          academicYear: normalizeAcademicYear(editYear),
          section: editSection.trim(),
          rollNumber: editRoll.trim(),
          phone: editPhone.trim(),
          isActive: editIsActive,
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Unable to save student changes.");
      }
      if (data.student) {
        setStudents((prev) => mergeStudentLists(prev, [data.student]));
      }
      setEditingStudent(null);
      setStatusMessage(data.message || "Student updated.");
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Unable to update student.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Stats Summary */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Total Student Logins
          </p>
          <p className="mt-2 text-2xl font-extrabold text-slate-900">
            {stats.total}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
            Active Accounts
          </p>
          <p className="mt-2 text-2xl font-extrabold text-emerald-700">
            {stats.active}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">
            Temp Password Pending
          </p>
          <p className="mt-2 text-2xl font-extrabold text-amber-700">
            {stats.tempPending}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-sky-700">
            ID Card Linked (Optional)
          </p>
          <p className="mt-2 text-2xl font-extrabold text-sky-700">
            {stats.withIdCard}
          </p>
        </div>
      </section>

      {/* Feedback Alerts */}
      {statusMessage && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
        >
          {statusMessage}
        </div>
      )}
      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-900"
        >
          {errorMessage}
        </div>
      )}
      {warnings.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <p className="font-semibold">Notes from import:</p>
          <ul className="mt-1 list-disc pl-5">
            {warnings.slice(0, 6).map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}
      {skippedErrors.length > 0 && (
        <div className="rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-xs text-orange-950">
          <p className="font-semibold">
            Skipped rows ({skippedErrors.length}):
          </p>
          <ul className="mt-1 max-h-32 list-disc overflow-y-auto pl-5">
            {skippedErrors.slice(0, 20).map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>
      )}

      {/* 1-Click Generator Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              1-Click Student Email &amp; Password Generator
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Generate student logins from an Excel/CSV file, one by one, or in
              bulk by Class &amp; Academic Year. ID Card Number is optional.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1">
            {(
              [
                { id: "excel", label: "Excel / CSV Upload" },
                { id: "single", label: "Single Student" },
                { id: "batch", label: "Multiple by Class & Year" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                  activeTab === tab.id
                    ? "bg-slate-900 text-white shadow-xs"
                    : "text-slate-600 hover:bg-white hover:text-slate-900"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Shared Email Domain & Password Settings */}
        <div className="mt-4 grid gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Auto-Generated Student Email Domain
            </label>
            <input
              type="text"
              value={emailDomain}
              onChange={(e) => setEmailDomain(e.target.value)}
              placeholder="student.depaulaska.edu"
              className={inputClass}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Temporary Password Length
            </label>
            <select
              value={passwordLength}
              onChange={(e) => setPasswordLength(Number(e.target.value))}
              className={inputClass}
            >
              <option value={6}>6 characters</option>
              <option value={8}>8 characters (Recommended)</option>
              <option value={10}>10 characters</option>
              <option value={12}>12 characters</option>
            </select>
          </div>

          <div className="flex items-end pb-1">
            <label className="inline-flex cursor-pointer items-center gap-2.5 text-xs font-medium text-slate-800">
              <input
                type="checkbox"
                checked={mustChangePassword}
                onChange={(e) => setMustChangePassword(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-amber-500 focus:ring-amber-400"
              />
              Require student to change temporary password on first login
            </label>
          </div>
        </div>

        {/* TAB 1: EXCEL / CSV UPLOAD */}
        {activeTab === "excel" && (
          <div className="mt-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4">
              <div className="text-xs text-slate-700">
                <p className="font-semibold text-slate-900">
                  Excel / CSV Columns Supported:
                </p>
                <p className="mt-1 leading-5">
                  Required: <strong>Student Name</strong>. Optional:{" "}
                  <strong>ID Card Number</strong>, <strong>Class</strong>,{" "}
                  <strong>Academic Year</strong>, <strong>Roll Number</strong>,{" "}
                  <strong>Section</strong>, <strong>Email ID</strong>,{" "}
                  <strong>Phone</strong>, <strong>Password</strong>. Leave Email
                  or Password blank to auto-generate in 1 click.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadSampleExcel}
                className="shrink-0 rounded-xl border border-amber-400 bg-white px-3.5 py-2 text-xs font-bold text-amber-900 transition hover:bg-amber-100"
              >
                Download Sample Excel (.xlsx)
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Fallback Academic Year (if omitted in Excel)
                </label>
                <select
                  value={excelFallbackYear}
                  onChange={(e) => setExcelFallbackYear(e.target.value)}
                  className={inputClass}
                >
                  {availableYears.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                  <option value="__custom__">Custom Year...</option>
                </select>
                {excelFallbackYear === "__custom__" && (
                  <input
                    type="text"
                    placeholder="e.g. 2027-28"
                    value={excelCustomYear}
                    onChange={(e) => setExcelCustomYear(e.target.value)}
                    className={inputClass}
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Fallback Class (if omitted in Excel/Sheet Name)
                </label>
                <select
                  value={excelFallbackClass}
                  onChange={(e) => setExcelFallbackClass(e.target.value)}
                  className={inputClass}
                >
                  <option value="">Use Class column / sheet name</option>
                  {SCHOOL_CLASSES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Select Excel / CSV File (.xlsx, .xls, .csv)
                </label>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={(e) => {
                    const f = e.target.files?.[0] ?? null;
                    setExcelFile(f);
                    setExcelPreviewRows([]);
                    setExcelPreviewTotal(0);
                  }}
                  className="mt-1.5 block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-900 file:px-3.5 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-slate-800"
                />
                {excelFile && (
                  <p className="mt-1 text-xs text-slate-500">
                    Selected: <strong>{excelFile.name}</strong> (
                    {Math.max(1, Math.round(excelFile.size / 1024))} KB)
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                disabled={busy || !excelFile}
                onClick={() => handleExcelAction(false)}
                className="rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-xs transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy
                  ? "Generating Student Logins..."
                  : "Upload Excel & Generate Logins (1-Click)"}
              </button>

              <button
                type="button"
                disabled={busy || !excelFile}
                onClick={() => handleExcelAction(true)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Preview Excel Rows
              </button>
            </div>

            {excelPreviewRows.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="mb-2 text-xs font-bold text-slate-800">
                  Preview ({excelPreviewRows.length} shown of{" "}
                  {excelPreviewTotal} total rows):
                </p>
                <div className="max-h-60 overflow-auto rounded-lg border border-slate-200 bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 text-slate-600">
                      <tr>
                        <th className="px-3 py-2">Name</th>
                        <th className="px-3 py-2">Class</th>
                        <th className="px-3 py-2">Year</th>
                        <th className="px-3 py-2">ID Card No.</th>
                        <th className="px-3 py-2">Roll No.</th>
                        <th className="px-3 py-2">Email (or Auto)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {excelPreviewRows.map((row, idx) => (
                        <tr key={idx}>
                          <td className="px-3 py-2 font-medium text-slate-900">
                            {row.name}
                          </td>
                          <td className="px-3 py-2">
                            {row.className ? (
                              formatClassLabel(row.className)
                            ) : (
                              <span className="text-red-600">Missing</span>
                            )}
                          </td>
                          <td className="px-3 py-2">
                            {row.academicYear || (
                              <span className="text-red-600">Missing</span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-slate-600">
                            {row.idCardNumber || "Optional"}
                          </td>
                          <td className="px-3 py-2 text-slate-600">
                            {row.rollNumber || "-"}
                          </td>
                          <td className="px-3 py-2 text-slate-600">
                            {row.email || "Auto-generate"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: SINGLE STUDENT GENERATE */}
        {activeTab === "single" && (
          <form onSubmit={handleSingleGenerate} className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Student Full Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={singleName}
                  onChange={(e) => setSingleName(e.target.value)}
                  placeholder="e.g. Aarav Sharma"
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Class <span className="text-red-500">*</span>
                </label>
                <select
                  value={singleClass}
                  onChange={(e) => setSingleClass(e.target.value)}
                  className={inputClass}
                >
                  {SCHOOL_CLASSES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Academic Year <span className="text-red-500">*</span>
                </label>
                <select
                  value={singleYear}
                  onChange={(e) => setSingleYear(e.target.value)}
                  className={inputClass}
                >
                  {availableYears.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                  <option value="__custom__">Custom Year...</option>
                </select>
                {singleYear === "__custom__" && (
                  <input
                    type="text"
                    placeholder="e.g. 2027-28"
                    value={singleCustomYear}
                    onChange={(e) => setSingleCustomYear(e.target.value)}
                    className={inputClass}
                  />
                )}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  ID Card Number (Optional)
                </label>
                <input
                  type="text"
                  value={singleIdCard}
                  onChange={(e) => setSingleIdCard(e.target.value)}
                  placeholder="e.g. ID-2026-042"
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Roll Number (Optional)
                </label>
                <input
                  type="text"
                  value={singleRoll}
                  onChange={(e) => setSingleRoll(e.target.value)}
                  placeholder="e.g. 12"
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Section (Optional)
                </label>
                <input
                  type="text"
                  value={singleSection}
                  onChange={(e) => setSingleSection(e.target.value)}
                  placeholder="e.g. A"
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Phone (Optional)
                </label>
                <input
                  type="text"
                  value={singlePhone}
                  onChange={(e) => setSinglePhone(e.target.value)}
                  placeholder="Parent mobile"
                  className={inputClass}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Email ID (Optional — Auto if blank)
                </label>
                <input
                  type="email"
                  value={singleEmail}
                  onChange={(e) => setSingleEmail(e.target.value)}
                  placeholder={`Auto @${emailDomain}`}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Login ID (Optional — Auto if blank)
                </label>
                <input
                  type="text"
                  value={singleLoginId}
                  onChange={(e) => setSingleLoginId(e.target.value)}
                  placeholder="Auto e.g. STU-26-10-..."
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Temp Password (Optional — Auto if blank)
                </label>
                <input
                  type="text"
                  value={singlePassword}
                  onChange={(e) => setSinglePassword(e.target.value)}
                  placeholder="Auto random password"
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-xs transition hover:bg-amber-300 disabled:opacity-50"
              >
                {busy ? "Generating..." : "Generate Student Login (1-Click)"}
              </button>
            </div>
          </form>
        )}

        {/* TAB 3: BATCH MULTIPLE BY CLASS & YEAR */}
        {activeTab === "batch" && (
          <div className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Target Class <span className="text-red-500">*</span>
                </label>
                <select
                  value={batchClass}
                  onChange={(e) => setBatchClass(e.target.value)}
                  className={inputClass}
                >
                  {SCHOOL_CLASSES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Academic Year <span className="text-red-500">*</span>
                </label>
                <select
                  value={batchYear}
                  onChange={(e) => setBatchYear(e.target.value)}
                  className={inputClass}
                >
                  {availableYears.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                  <option value="__custom__">Custom Year...</option>
                </select>
                {batchYear === "__custom__" && (
                  <input
                    type="text"
                    placeholder="e.g. 2027-28"
                    value={batchCustomYear}
                    onChange={(e) => setBatchCustomYear(e.target.value)}
                    className={inputClass}
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Default Section (Optional)
                </label>
                <input
                  type="text"
                  value={batchDefaultSection}
                  onChange={(e) => setBatchDefaultSection(e.target.value)}
                  placeholder="e.g. A"
                  className={inputClass}
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <label className="block text-xs font-semibold text-slate-700">
                Quick Paste Multiple Students (one per line:{" "}
                <span className="font-normal text-slate-500">
                  Student Name, ID Card No (optional), Roll No (optional),
                  Section (optional), Email (optional)
                </span>
                )
              </label>
              <textarea
                rows={3}
                value={batchPasteText}
                onChange={(e) => setBatchPasteText(e.target.value)}
                placeholder={
                  "Aarav Sharma, ID-2026-101, 1, A\nAnanya Patel, , 2, A\nRohan Das"
                }
                className={`${inputClass} font-mono text-xs`}
              />
              <div className="mt-2.5 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleParseBatchLines}
                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800"
                >
                  Add Pasted Lines to Table
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const nextSeed = batchSeed + 1;
                    setBatchSeed(nextSeed);
                    setBatchRows((prev) => [
                      ...prev,
                      ...makeEmptyBatchRows(5, nextSeed),
                    ]);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                >
                  + Add 5 Blank Rows
                </button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead className="bg-slate-100 text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5">#</th>
                    <th className="px-3 py-2.5">Student Name *</th>
                    <th className="px-3 py-2.5">ID Card No. (Opt)</th>
                    <th className="px-3 py-2.5">Roll No. (Opt)</th>
                    <th className="px-3 py-2.5">Section (Opt)</th>
                    <th className="px-3 py-2.5">Email ID (Auto if blank)</th>
                    <th className="px-3 py-2.5">Password (Auto if blank)</th>
                    <th className="px-3 py-2.5 text-right">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {batchRows.map((row, idx) => (
                    <tr key={row.key}>
                      <td className="px-3 py-2 text-slate-400">{idx + 1}</td>
                      <td className="px-2 py-1.5">
                        <input
                          type="text"
                          value={row.name}
                          onChange={(e) =>
                            setBatchRows((prev) =>
                              prev.map((r) =>
                                r.key === row.key
                                  ? { ...r, name: e.target.value }
                                  : r,
                              ),
                            )
                          }
                          placeholder="Student Name"
                          className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-amber-500"
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          type="text"
                          value={row.idCardNumber}
                          onChange={(e) =>
                            setBatchRows((prev) =>
                              prev.map((r) =>
                                r.key === row.key
                                  ? { ...r, idCardNumber: e.target.value }
                                  : r,
                              ),
                            )
                          }
                          placeholder="Optional"
                          className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-amber-500"
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          type="text"
                          value={row.rollNumber}
                          onChange={(e) =>
                            setBatchRows((prev) =>
                              prev.map((r) =>
                                r.key === row.key
                                  ? { ...r, rollNumber: e.target.value }
                                  : r,
                              ),
                            )
                          }
                          placeholder="Opt"
                          className="w-20 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-amber-500"
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          type="text"
                          value={row.section}
                          onChange={(e) =>
                            setBatchRows((prev) =>
                              prev.map((r) =>
                                r.key === row.key
                                  ? { ...r, section: e.target.value }
                                  : r,
                              ),
                            )
                          }
                          placeholder={batchDefaultSection || "Opt"}
                          className="w-16 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-amber-500"
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          type="text"
                          value={row.email}
                          onChange={(e) =>
                            setBatchRows((prev) =>
                              prev.map((r) =>
                                r.key === row.key
                                  ? { ...r, email: e.target.value }
                                  : r,
                              ),
                            )
                          }
                          placeholder="Auto-generate"
                          className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-amber-500"
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          type="text"
                          value={row.password}
                          onChange={(e) =>
                            setBatchRows((prev) =>
                              prev.map((r) =>
                                r.key === row.key
                                  ? { ...r, password: e.target.value }
                                  : r,
                              ),
                            )
                          }
                          placeholder="Auto random"
                          className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-amber-500"
                        />
                      </td>
                      <td className="px-3 py-1.5 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setBatchRows((prev) =>
                              prev.length > 1
                                ? prev.filter((r) => r.key !== row.key)
                                : prev,
                            )
                          }
                          className="text-xs font-semibold text-red-600 hover:text-red-800"
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleBatchGenerate}
              className="rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-xs transition hover:bg-amber-300 disabled:opacity-50"
            >
              {busy
                ? "Generating All Logins..."
                : "Generate All Student Logins (1-Click)"}
            </button>
          </div>
        )}
      </section>

      {/* Generated Credentials Export Panel */}
      {generatedCredentials.length > 0 && (
        <section className="rounded-2xl border-2 border-emerald-400 bg-emerald-50/70 p-5 shadow-xs sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                Credentials Ready — Save or Share Now
              </p>
              <h3 className="mt-1 text-lg font-bold text-slate-900">
                {generatedHeadline}
              </h3>
              <p className="mt-0.5 text-xs text-slate-600">
                Temporary passwords are shown once below. Download Excel/CSV or
                copy before leaving this page.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleCopyAllCredentials}
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 transition hover:bg-slate-100"
              >
                {copiedBanner ? "Copied All!" : "Copy All"}
              </button>
              <button
                type="button"
                onClick={handleDownloadCredentialsExcel}
                className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-emerald-700"
              >
                Download Excel (.xlsx)
              </button>
              <button
                type="button"
                onClick={handleDownloadCredentialsCsv}
                className="rounded-xl border border-emerald-300 bg-white px-3.5 py-2 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100"
              >
                Download CSV
              </button>
              <button
                type="button"
                onClick={() => setGeneratedCredentials([])}
                className="rounded-xl px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-white hover:text-slate-800"
              >
                Dismiss
              </button>
            </div>
          </div>

          <div className="mt-4 max-h-80 overflow-auto rounded-xl border border-emerald-200 bg-white">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead className="bg-emerald-100/70 text-emerald-950">
                <tr>
                  <th className="px-3 py-2.5">Student Name</th>
                  <th className="px-3 py-2.5">Class / Year</th>
                  <th className="px-3 py-2.5">ID Card No.</th>
                  <th className="px-3 py-2.5">Email ID</th>
                  <th className="px-3 py-2.5">Login ID</th>
                  <th className="px-3 py-2.5">Temporary Password</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {generatedCredentials.map((cred) => (
                  <tr key={cred.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2.5 font-semibold text-slate-900">
                      {cred.name}
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">
                      {formatClassLabel(cred.className)} · {cred.academicYear}
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">
                      {cred.idCardNumber || "—"}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-slate-800">
                      {cred.email}
                    </td>
                    <td className="px-3 py-2.5 font-mono font-semibold text-slate-800">
                      {cred.loginId}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="inline-block rounded-md bg-amber-100 px-2 py-0.5 font-mono font-bold text-amber-950">
                        {cred.temporaryPassword}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Student Accounts Directory */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Student Login Directory ({filteredStudents.length})
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Students can sign in at{" "}
              <a
                href="/student/login"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-amber-700 underline"
              >
                /student/login
              </a>{" "}
              using their Email ID, Login ID, or ID Card Number.
            </p>
          </div>

          <button
            type="button"
            disabled={refreshing}
            onClick={handleRefreshList}
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            {refreshing ? "Refreshing..." : "Refresh Directory"}
          </button>
        </div>

        {/* Filters */}
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name, email, login ID, ID card, roll..."
            className={inputClass}
          />

          <select
            value={filterYear}
            onChange={(e) => setFilterYear(e.target.value)}
            className={inputClass}
          >
            <option value="all">All Academic Years</option>
            {availableYears.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <select
            value={filterClass}
            onChange={(e) => setFilterClass(e.target.value)}
            className={inputClass}
          >
            <option value="all">All Classes</option>
            {SCHOOL_CLASSES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className={inputClass}
          >
            <option value="all">All Statuses</option>
            <option value="active">Active Only</option>
            <option value="locked">Locked Only</option>
            <option value="temp_password">Temp Password Pending</option>
          </select>
        </div>

        {/* Bulk Actions Toolbar */}
        {selectedIds.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-300 bg-slate-900 px-4 py-3 text-white">
            <span className="text-xs font-bold">
              {selectedIds.length} student(s) selected
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={handleBulkResetPasswords}
                className="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-amber-300"
              >
                Reset Temp Passwords
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleToggleActive(selectedIds, true)}
                className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500"
              >
                Activate
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleToggleActive(selectedIds, false)}
                className="rounded-lg bg-slate-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-600"
              >
                Lock
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleDeleteStudents(selectedIds)}
                className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-red-500"
              >
                Delete
              </button>
            </div>
          </div>
        )}

        {/* Table */}
        {filteredStudents.length === 0 ? (
          <div className="mt-5 rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
            No student logins match the current filter. Use the generator above
            to upload an Excel sheet or create logins in one click.
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[920px] text-left text-xs">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="w-10 px-3 py-3">
                    <input
                      type="checkbox"
                      checked={allFilteredSelected}
                      aria-label="Select all visible students"
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedIds(filteredStudents.map((s) => s.id));
                        } else {
                          setSelectedIds([]);
                        }
                      }}
                    />
                  </th>
                  <th className="px-3 py-3 font-semibold">Student</th>
                  <th className="px-3 py-3 font-semibold">Class &amp; Year</th>
                  <th className="px-3 py-3 font-semibold">ID Card No.</th>
                  <th className="px-3 py-3 font-semibold">Email &amp; Login ID</th>
                  <th className="px-3 py-3 font-semibold">Status &amp; Login</th>
                  <th className="px-3 py-3 text-right font-semibold">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStudents.map((student) => {
                  const checked = selectedIds.includes(student.id);
                  return (
                    <tr key={student.id} className="hover:bg-slate-50/80">
                      <td className="px-3 py-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          aria-label={`Select ${student.name}`}
                          onChange={(e) => {
                            setSelectedIds((prev) =>
                              e.target.checked
                                ? [...prev, student.id]
                                : prev.filter((id) => id !== student.id),
                            );
                          }}
                        />
                      </td>
                      <td className="px-3 py-3">
                        <p className="font-semibold text-slate-900">
                          {student.name}
                        </p>
                        {student.phone && (
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {student.phone}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-3 text-slate-700">
                        <p className="font-medium">
                          {formatClassLabel(student.className)}
                          {student.section ? ` (${student.section})` : ""}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {student.academicYear}
                          {student.rollNumber
                            ? ` · Roll ${student.rollNumber}`
                            : ""}
                        </p>
                      </td>
                      <td className="px-3 py-3 font-mono text-slate-700">
                        {student.idCardNumber || (
                          <span className="font-sans text-slate-400">
                            Optional
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <p className="font-mono text-slate-800">
                          {student.email}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                          ID: {student.loginId}
                        </p>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap gap-1">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              student.isActive
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-red-100 text-red-800"
                            }`}
                          >
                            {student.isActive ? "Active" : "Locked"}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              student.mustChangePassword
                                ? "bg-amber-100 text-amber-800"
                                : "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {student.mustChangePassword
                              ? "Temp Password"
                              : "Updated"}
                          </span>
                        </div>
                        <p className="mt-1 text-[10px] text-slate-400">
                          Last login: {formatDateTime(student.lastLoginAt)}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleResetPasswordSingle(student)}
                            className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                          >
                            Reset Password
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => openEditModal(student)}
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              handleToggleActive(
                                [student.id],
                                !student.isActive,
                              )
                            }
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            {student.isActive ? "Lock" : "Unlock"}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDeleteStudents([student.id])}
                            className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Edit Modal */}
      {editingStudent && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
        >
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-lg font-bold text-slate-900">
                Edit Student Account
              </h3>
              <button
                type="button"
                onClick={() => setEditingStudent(null)}
                className="rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100"
              >
                Close
              </button>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Student Name *
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Email ID *
                </label>
                <input
                  type="email"
                  required
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Login ID *
                </label>
                <input
                  type="text"
                  required
                  value={editLoginId}
                  onChange={(e) => setEditLoginId(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  ID Card Number (Optional)
                </label>
                <input
                  type="text"
                  value={editIdCard}
                  onChange={(e) => setEditIdCard(e.target.value)}
                  placeholder="Optional"
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Class *
                </label>
                <select
                  value={editClass}
                  onChange={(e) => setEditClass(e.target.value)}
                  className={inputClass}
                >
                  {SCHOOL_CLASSES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Academic Year *
                </label>
                <input
                  type="text"
                  required
                  value={editYear}
                  onChange={(e) => setEditYear(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Section (Optional)
                </label>
                <input
                  type="text"
                  value={editSection}
                  onChange={(e) => setEditSection(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Roll Number (Optional)
                </label>
                <input
                  type="text"
                  value={editRoll}
                  onChange={(e) => setEditRoll(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Phone (Optional)
                </label>
                <input
                  type="text"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div className="flex items-end pb-2">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-800">
                  <input
                    type="checkbox"
                    checked={editIsActive}
                    onChange={(e) => setEditIsActive(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  Account Active (Students can sign in)
                </label>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-3 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setEditingStudent(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-amber-400 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-50"
              >
                {busy ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
