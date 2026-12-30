"use client";

import Link from "next/link";
import { useCallback, useMemo, useState, type FormEvent } from "react";
import { copyTextCrossBrowser } from "@/lib/browser-compat";
import {
  ADMIN_MODULES,
  ADMIN_PERMISSION_KEYS,
  getModuleByKey,
  type AdminPermissionKey,
  type AdminRole,
} from "@/lib/admin-permissions";

export type AdminAccount = {
  id: string;
  name: string;
  email: string;
  loginId: string;
  designation: string;
  role: AdminRole;
  permissions: AdminPermissionKey[];
  isActive: boolean;
  mustChangePassword: boolean;
  passwordChangedAt: string | null;
  lastLoginAt: string | null;
  createdAt: string;
};

export type TaskItem = {
  id: string;
  title: string;
  description: string;
  permissionKey: string;
  assignedTo: string;
  assignedToName: string;
  assignedToLoginId: string;
  assignedBy: string;
  priority: "Low" | "Normal" | "High" | "Urgent";
  status: "Pending" | "In Progress" | "Completed";
  dueDate: string;
  createdAt: string;
};

type GeneratedCredentials = {
  name: string;
  loginId: string;
  email: string;
  temporaryPassword: string;
  mustChangePassword: boolean;
  actionLabel: string;
};

const inputClass =
  "mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-100";

function cleanIdPrefix(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9._-]/g, "")
    .slice(0, 12);
}

function cleanEmailDomain(raw: string): string {
  return raw
    .trim()
    .replace(/^@+/, "")
    .toLowerCase()
    .replace(/[^a-z0-9.-]/g, "")
    .slice(0, 120);
}

function clientGenerateLoginId(name: string, idPrefix = "SCH"): string {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 6)
    .toUpperCase();
  const slug = cleaned || "TEACH";
  const randomDigits =
    typeof window !== "undefined" && window.crypto
      ? (window.crypto.getRandomValues(new Uint32Array(1))[0] % 900) + 100
      : 101;
  const prefix = cleanIdPrefix(idPrefix);
  return prefix ? `${prefix}-${slug}-${randomDigits}` : `${slug}-${randomDigits}`;
}

function clientGeneratePassword(length = 10): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghjkmnpqrstuvwxyz";
  const digits = "23456789";
  const symbols = "@#$%&*";
  const all = upper + lower + digits + symbols;

  const nextIndex = (max: number) => {
    if (typeof window !== "undefined" && window.crypto) {
      return window.crypto.getRandomValues(new Uint32Array(1))[0] % max;
    }
    return 0;
  };

  const chars = [
    upper[nextIndex(upper.length)],
    lower[nextIndex(lower.length)],
    digits[nextIndex(digits.length)],
    symbols[nextIndex(symbols.length)],
  ];
  while (chars.length < length) {
    chars.push(all[nextIndex(all.length)]);
  }
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = nextIndex(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

function formatDateTime(value: string | null): string {
  if (!value) return "Never";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Never";
  return date.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function AdminManagementPanel({
  initialTab = "admins",
  initialAdmins,
  initialCurrentAdminId,
  initialTasks,
  initialStaffIdPrefix = "SCH",
  initialStaffEmailDomain = "school.local",
}: {
  initialTab?: "admins" | "tasks";
  initialAdmins: AdminAccount[];
  initialCurrentAdminId: string;
  initialTasks: TaskItem[];
  initialStaffIdPrefix?: string;
  initialStaffEmailDomain?: string;
}) {
  const [activeTab, setActiveTab] = useState<"admins" | "tasks">(initialTab);
  const [admins, setAdmins] = useState<AdminAccount[]>(initialAdmins);
  const [currentAdminId, setCurrentAdminId] = useState(initialCurrentAdminId);
  const [tasks, setTasks] = useState<TaskItem[]>(initialTasks);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [generatedCreds, setGeneratedCreds] =
    useState<GeneratedCredentials | null>(null);
  const [copiedText, setCopiedText] = useState("");

  // Generator Format Settings (Admin Configurable)
  const [idPrefix, setIdPrefix] = useState(initialStaffIdPrefix);
  const [emailDomain, setEmailDomain] = useState(initialStaffEmailDomain);
  const [passwordLength, setPasswordLength] = useState<number>(10);
  const [savingDefaults, setSavingDefaults] = useState(false);

  // Create Admin Form
  const [name, setName] = useState("");
  const [designation, setDesignation] = useState("");
  const [loginId, setLoginId] = useState("");
  const [email, setEmail] = useState("");
  const [tempPassword, setTempPassword] = useState("");
  const [showTempPassword, setShowTempPassword] = useState(true);
  const [role, setRole] = useState<AdminRole>("admin");
  const [accountRoleOption, setAccountRoleOption] = useState<
    "admin" | "principal" | "accountant" | "superadmin"
  >("admin");
  const [mustChangePassword, setMustChangePassword] = useState(true);
  const [selectedPermissions, setSelectedPermissions] = useState<
    AdminPermissionKey[]
  >(["notices", "events", "gallery"]);
  const [creating, setCreating] = useState(false);

  // Edit Admin state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editDesignation, setEditDesignation] = useState("");
  const [editLoginId, setEditLoginId] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editRole, setEditRole] = useState<AdminRole>("admin");
  const [editActive, setEditActive] = useState(true);
  const [editPermissions, setEditPermissions] = useState<AdminPermissionKey[]>(
    [],
  );
  const [savingEdit, setSavingEdit] = useState(false);

  // Admin list filter
  const [search, setSearch] = useState("");

  // Task Form
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDescription, setTaskDescription] = useState("");
  const [taskAssignee, setTaskAssignee] = useState(() => {
    const firstTeacher = initialAdmins.find(
      (a) => a.role === "admin" && a.isActive,
    );
    return firstTeacher?.id ?? initialAdmins[0]?.id ?? "";
  });
  const [taskModule, setTaskModule] = useState<string>("exam-results");
  const [taskPriority, setTaskPriority] =
    useState<TaskItem["priority"]>("Normal");
  const [taskDueDate, setTaskDueDate] = useState("");
  const [grantModulePermission, setGrantModulePermission] = useState(true);
  const [creatingTask, setCreatingTask] = useState(false);

  // Task filter
  const [taskStatusFilter, setTaskStatusFilter] = useState<string>("All");
  const [taskAssigneeFilter, setTaskAssigneeFilter] = useState<string>("All");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [adminsRes, tasksRes] = await Promise.all([
        fetch("/api/admin/admins", { cache: "no-store" }),
        fetch("/api/admin/tasks", { cache: "no-store" }),
      ]);

      const adminsData = await adminsRes.json();
      if (!adminsRes.ok || !adminsData.success) {
        throw new Error(adminsData.error || "Unable to load admin accounts.");
      }

      const tasksData = await tasksRes.json();
      if (!tasksRes.ok || !tasksData.success) {
        throw new Error(tasksData.error || "Unable to load tasks.");
      }

      const loadedAdmins: AdminAccount[] = adminsData.admins ?? [];
      setAdmins(loadedAdmins);
      setCurrentAdminId(adminsData.currentAdminId || "");
      setTasks(tasksData.tasks ?? []);

      setTaskAssignee((prev) => {
        if (prev && loadedAdmins.some((a) => a.id === prev)) return prev;
        const firstTeacher = loadedAdmins.find(
          (a) => a.role === "admin" && a.isActive,
        );
        return firstTeacher?.id ?? loadedAdmins[0]?.id ?? "";
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load admin data.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  function togglePermission(
    list: AdminPermissionKey[],
    setter: (next: AdminPermissionKey[]) => void,
    key: AdminPermissionKey,
  ) {
    if (list.includes(key)) {
      setter(list.filter((item) => item !== key));
    } else {
      setter([...list, key]);
    }
  }

  function resolvedDomain() {
    return cleanEmailDomain(emailDomain) || "school.local";
  }

  function isAutoEmail(currentEmail: string) {
    const trimmed = currentEmail.trim().toLowerCase();
    if (!trimmed) return true;
    const currentLogin = loginId.trim().toLowerCase();
    return Boolean(currentLogin && trimmed.startsWith(`${currentLogin}@`));
  }

  function handleGenerateIdAndPassword() {
    const nextId = clientGenerateLoginId(name || "TEACH", idPrefix);
    const nextPassword = clientGeneratePassword(passwordLength);
    const domain = resolvedDomain();
    const shouldSyncEmail = isAutoEmail(email);
    setLoginId(nextId);
    setTempPassword(nextPassword);
    if (shouldSyncEmail) {
      setEmail(`${nextId.toLowerCase()}@${domain}`);
    }
  }

  async function handleSaveGeneratorDefaults() {
    if (savingDefaults) return;
    setSavingDefaults(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          staffIdPrefix: cleanIdPrefix(idPrefix),
          staffEmailDomain: resolvedDomain(),
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Unable to save credential format defaults.");
      }
      if (data.settings) {
        setIdPrefix(data.settings.staffIdPrefix ?? "");
        setEmailDomain(data.settings.staffEmailDomain ?? "school.local");
      }
      setMessage(
        data.message || "Credential generator defaults saved for this admin portal.",
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save credential format defaults.",
      );
    } finally {
      setSavingDefaults(false);
    }
  }

  async function copyToClipboard(label: string, text: string) {
    const ok = await copyTextCrossBrowser(text);
    if (ok) {
      setCopiedText(label);
      setTimeout(() => setCopiedText(""), 2500);
    } else {
      setError("Clipboard permission denied. Copy the text manually.");
    }
  }

  async function handleCreateAdmin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (creating) return;

    setCreating(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/admin/admins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          designation,
          loginId,
          email,
          password: tempPassword,
          idPrefix: cleanIdPrefix(idPrefix),
          emailDomain: resolvedDomain(),
          passwordLength,
          role,
          mustChangePassword,
          permissions: role === "superadmin" ? [] : selectedPermissions,
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Unable to create teacher/admin account.");
      }

      setGeneratedCreds({
        name: data.admin.name,
        loginId: data.credentials.loginId,
        email: data.credentials.email,
        temporaryPassword: data.credentials.temporaryPassword,
        mustChangePassword: data.credentials.mustChangePassword,
        actionLabel: "New Account Created",
      });
      setMessage(data.message || "Teacher/Admin account created.");
      setName("");
      setDesignation("");
      setAccountRoleOption("admin");
      setLoginId("");
      setEmail("");
      setTempPassword("");
      await loadAll();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create admin account.",
      );
    } finally {
      setCreating(false);
    }
  }

  function startEditing(account: AdminAccount) {
    setEditingId(account.id);
    setEditName(account.name);
    setEditDesignation(account.designation);
    setEditLoginId(account.loginId);
    setEditEmail(account.email);
    setEditRole(account.role);
    setEditActive(account.isActive);
    setEditPermissions(account.permissions);
    setError("");
    setMessage("");
  }

  async function handleSaveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingId || savingEdit) return;

    setSavingEdit(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/admins", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingId,
          name: editName,
          designation: editDesignation,
          loginId: editLoginId,
          email: editEmail,
          role: editRole,
          isActive: editActive,
          permissions: editRole === "superadmin" ? [] : editPermissions,
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Unable to update account.");
      }
      setMessage(data.message || "Updated account and job permissions.");
      setEditingId(null);
      await loadAll();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update account.",
      );
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleResetPassword(account: AdminAccount) {
    if (
      !window.confirm(
        `Generate a new temporary password for ${account.name}?\n\nTheir previous password will stop working immediately, and they will be asked to change their password on their next login.`,
      )
    ) {
      return;
    }

    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/admins", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: account.id,
          action: "reset-password",
          mustChangePassword: true,
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Unable to reset password.");
      }

      setGeneratedCreds({
        name: account.name,
        loginId: data.credentials.loginId,
        email: data.credentials.email,
        temporaryPassword: data.credentials.temporaryPassword,
        mustChangePassword: true,
        actionLabel: "New Temporary Password Generated",
      });
      setMessage(data.message || "New temporary password generated.");
      await loadAll();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to reset password.",
      );
    }
  }

  async function handleDeleteAdmin(account: AdminAccount) {
    if (
      !window.confirm(
        `Delete ${account.name} (${account.loginId || account.email})? This will also remove tasks assigned to them.`,
      )
    ) {
      return;
    }

    setError("");
    setMessage("");
    try {
      const response = await fetch(
        `/api/admin/admins?id=${encodeURIComponent(account.id)}`,
        { method: "DELETE" },
      );
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Unable to remove account.");
      }
      setMessage(data.message || "Account removed.");
      if (editingId === account.id) setEditingId(null);
      await loadAll();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to remove account.",
      );
    }
  }

  async function handleCreateTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (creatingTask) return;

    setCreatingTask(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: taskTitle,
          description: taskDescription,
          assignedTo: taskAssignee,
          permissionKey: taskModule,
          priority: taskPriority,
          dueDate: taskDueDate || null,
          grantPermission: grantModulePermission,
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Unable to assign task.");
      }

      setTaskTitle("");
      setTaskDescription("");
      setTaskDueDate("");
      setMessage(data.message || "Task assigned to teacher.");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to assign task.");
    } finally {
      setCreatingTask(false);
    }
  }

  async function handleUpdateTaskStatus(
    taskId: string,
    status: TaskItem["status"],
  ) {
    setError("");
    try {
      const response = await fetch("/api/admin/tasks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: taskId, status }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Unable to update task.");
      }
      setTasks((prev) =>
        prev.map((item) => (item.id === taskId ? data.task : item)),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update task.");
    }
  }

  async function handleDeleteTask(taskId: string) {
    if (!window.confirm("Remove this task?")) return;
    setError("");
    try {
      const response = await fetch(
        `/api/admin/tasks?id=${encodeURIComponent(taskId)}`,
        { method: "DELETE" },
      );
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Unable to delete task.");
      }
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
      setMessage("Task removed.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete task.");
    }
  }

  const filteredAdmins = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return admins;
    return admins.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q) ||
        a.loginId.toLowerCase().includes(q) ||
        a.designation.toLowerCase().includes(q),
    );
  }, [admins, search]);

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (taskStatusFilter !== "All" && t.status !== taskStatusFilter) {
        return false;
      }
      if (taskAssigneeFilter !== "All" && t.assignedTo !== taskAssigneeFilter) {
        return false;
      }
      return true;
    });
  }, [tasks, taskStatusFilter, taskAssigneeFilter]);

  const stats = useMemo(() => {
    const teacherCount = admins.filter((a) => a.role === "admin").length;
    const pendingPwd = admins.filter((a) => a.mustChangePassword).length;
    const activeTasks = tasks.filter((t) => t.status !== "Completed").length;
    return {
      total: admins.length,
      teachers: teacherCount,
      pendingPwd,
      activeTasks,
    };
  }, [admins, tasks]);

  return (
    <main className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-700">
            Super Admin Control Center
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
            Manage Admins &amp; Tasks
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600">
            Generate teacher Login IDs and temporary passwords, assign allowed
            jobs, and track tasks. When teachers sign in with a generated
            password, they are automatically required to set their own password
            first.
          </p>
        </div>

        <Link
          href="/admin/dashboard"
          className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
        >
          ← Back to Overview
        </Link>
      </header>

      {/* Summary Stats */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Total Accounts
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {stats.total}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Teacher Admins
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {stats.teachers}
          </p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-800">
            Awaiting Password Change
          </p>
          <p className="mt-2 text-2xl font-bold text-amber-900">
            {stats.pendingPwd}
          </p>
        </div>
        <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-sky-800">
            Active Assigned Tasks
          </p>
          <p className="mt-2 text-2xl font-bold text-sky-900">
            {stats.activeTasks}
          </p>
        </div>
      </section>

      {/* Immediate Generated Credentials Card */}
      {generatedCreds && (
        <section className="rounded-2xl border-2 border-emerald-500 bg-emerald-50 p-5 shadow-md">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <span className="inline-block rounded-full bg-emerald-600 px-3 py-0.5 text-xs font-bold uppercase tracking-wider text-white">
                {generatedCreds.actionLabel}
              </span>
              <h2 className="mt-2 text-lg font-bold text-slate-900">
                Credentials for {generatedCreds.name}
              </h2>
              <p className="mt-1 text-xs text-slate-700">
                Copy and share these credentials now. For security, the
                plain-text password is not shown again after you dismiss this
                box.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setGeneratedCreds(null)}
              className="rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-emerald-100"
            >
              Dismiss
            </button>
          </div>

          <div className="mt-4 grid gap-3 rounded-xl border border-emerald-200 bg-white p-4 sm:grid-cols-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Teacher Login ID
              </p>
              <p className="mt-1 font-mono text-sm font-bold text-slate-900">
                {generatedCreds.loginId}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Email (Also works for login)
              </p>
              <p className="mt-1 break-all font-mono text-sm font-semibold text-slate-800">
                {generatedCreds.email}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Generated Temporary Password
              </p>
              <p className="mt-1 font-mono text-sm font-bold text-emerald-700">
                {generatedCreds.temporaryPassword}
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() =>
                void copyToClipboard(
                  "creds",
                  `Login ID: ${generatedCreds.loginId}\nPassword: ${generatedCreds.temporaryPassword}`,
                )
              }
              className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-800"
            >
              {copiedText === "creds"
                ? "✓ Copied ID & Password"
                : "Copy Login ID & Password"}
            </button>
            <button
              type="button"
              onClick={() =>
                void copyToClipboard(
                  "invite",
                  `Affiliated Senior Secondary School Admin Portal Login\nURL: ${window.location.origin}/admin/login\nLogin ID: ${generatedCreds.loginId}\nEmail: ${generatedCreds.email}\nTemporary Password: ${generatedCreds.temporaryPassword}\n\nNote: After signing in, you will be asked to change your password before starting your assigned work.`,
                )
              }
              className="rounded-xl border border-emerald-400 bg-white px-4 py-2 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100"
            >
              {copiedText === "invite"
                ? "✓ Copied Full Message"
                : "Copy Shareable Login Message"}
            </button>
            {generatedCreds.mustChangePassword && (
              <span className="text-xs font-medium text-emerald-900">
                ✓ Teacher will be forced to change password on next login.
              </span>
            )}
          </div>
        </section>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {message}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("admins")}
          className={`rounded-xl px-4 py-2.5 text-sm font-bold transition ${
            activeTab === "admins"
              ? "bg-slate-900 text-white"
              : "bg-white text-slate-700 hover:bg-slate-200/70"
          }`}
        >
          Teachers, ID/Password &amp; Job Permissions ({admins.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("tasks")}
          className={`rounded-xl px-4 py-2.5 text-sm font-bold transition ${
            activeTab === "tasks"
              ? "bg-slate-900 text-white"
              : "bg-white text-slate-700 hover:bg-slate-200/70"
          }`}
        >
          Manage Tasks ({tasks.length})
        </button>
      </div>

      {activeTab === "admins" ? (
        <div className="space-y-8">
          {/* Create Teacher / Admin Card */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  Create Teacher / Admin &amp; Generate Credentials
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Generate a Login ID &amp; temporary password, and choose
                  which school jobs this teacher can perform after changing their
                  password.
                </p>
              </div>
              <button
                type="button"
                onClick={handleGenerateIdAndPassword}
                className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-amber-300"
              >
                ⚡ Auto-Generate ID &amp; Password
              </button>
            </div>

            {/* Customizable Generator Settings */}
            <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50/90 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Credential Generator Settings (Set Your Own Format)
                  </p>
                  <p className="text-xs text-slate-500">
                    Customize the auto-generated Login ID prefix, Email domain,
                    and Password length, or enter any custom Login ID &amp;
                    Email directly below.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={savingDefaults}
                  onClick={() => void handleSaveGeneratorDefaults()}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 transition hover:bg-slate-100 disabled:opacity-60"
                >
                  {savingDefaults ? "Saving..." : "Save as Default"}
                </button>
              </div>

              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Login ID Prefix (Optional)
                  </label>
                  <input
                    type="text"
                    maxLength={12}
                    placeholder="e.g. SCH, STAFF, or leave blank"
                    value={idPrefix}
                    onChange={(e) => setIdPrefix(cleanIdPrefix(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Email Domain (@)
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    placeholder="e.g. gmail.com or myschool.edu.in"
                    value={emailDomain}
                    onChange={(e) => {
                      const nextDomain = e.target.value
                        .replace(/^@+/, "")
                        .toLowerCase()
                        .replace(/\s+/g, "");
                      setEmailDomain(nextDomain);
                      const cleanedNext = cleanEmailDomain(nextDomain);
                      if (cleanedNext && loginId.trim() && isAutoEmail(email)) {
                        setEmail(`${loginId.trim().toLowerCase()}@${cleanedNext}`);
                      }
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Password Length
                  </label>
                  <select
                    value={passwordLength}
                    onChange={(e) => setPasswordLength(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
                  >
                    <option value={8}>8 characters</option>
                    <option value={10}>10 characters (Default)</option>
                    <option value={12}>12 characters</option>
                    <option value={14}>14 characters</option>
                  </select>
                </div>
              </div>
            </div>

            <form onSubmit={handleCreateAdmin} className="mt-5 space-y-5">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                    Teacher / Admin Name *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    placeholder="e.g. Mrs. Sunita Mohanty"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                    Designation / Department
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    placeholder="e.g. Exam Coordinator / PGT"
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                    Account Role
                  </label>
                  <select
                    value={accountRoleOption}
                    onChange={(e) => {
                      const next = e.target.value as
                        | "admin"
                        | "principal"
                        | "accountant"
                        | "superadmin";
                      setAccountRoleOption(next);
                      if (next === "superadmin") {
                        setRole("superadmin");
                      } else {
                        setRole("admin");
                        if (next === "principal") {
                          setDesignation("Principal");
                        } else if (next === "accountant") {
                          setDesignation("Accountant");
                        }
                      }
                    }}
                    className={inputClass}
                  >
                    <option value="admin">
                      Teacher / Staff Admin (Assigned Jobs Only)
                    </option>
                    <option value="principal">
                      Principal
                    </option>
                    <option value="accountant">
                      Accountant
                    </option>
                    <option value="superadmin">
                      Super Admin (Full Control)
                    </option>
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                      Login ID
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const nextId = clientGenerateLoginId(
                          name || "TEACH",
                          idPrefix,
                        );
                        const domain = resolvedDomain();
                        const shouldSyncEmail = isAutoEmail(email);
                        setLoginId(nextId);
                        if (shouldSyncEmail) {
                          setEmail(`${nextId.toLowerCase()}@${domain}`);
                        }
                      }}
                      className="text-xs font-semibold text-amber-700 hover:underline"
                    >
                      Generate ID
                    </button>
                  </div>
                  <input
                    type="text"
                    maxLength={40}
                    placeholder={`Auto-generated if blank (e.g. ${
                      cleanIdPrefix(idPrefix)
                        ? `${cleanIdPrefix(idPrefix)}-SUNITA-412`
                        : "SUNITA-412"
                    })`}
                    value={loginId}
                    onChange={(e) => setLoginId(e.target.value.toUpperCase())}
                    className={`${inputClass} font-mono`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                    Email Address (Optional)
                  </label>
                  <input
                    type="email"
                    maxLength={254}
                    placeholder={`Auto-created as @${resolvedDomain()} if blank`}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                      Temporary Password
                    </label>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setShowTempPassword((v) => !v)}
                        className="text-xs font-medium text-slate-500 hover:text-slate-800"
                      >
                        {showTempPassword ? "Hide" : "Show"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setTempPassword(
                            clientGeneratePassword(passwordLength),
                          )
                        }
                        className="text-xs font-semibold text-amber-700 hover:underline"
                      >
                        Generate Password
                      </button>
                    </div>
                  </div>
                  <input
                    type={showTempPassword ? "text" : "password"}
                    maxLength={128}
                    placeholder="Auto-generated strong password if blank"
                    value={tempPassword}
                    onChange={(e) => setTempPassword(e.target.value)}
                    className={`${inputClass} font-mono`}
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-sm font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={mustChangePassword}
                  onChange={(e) => setMustChangePassword(e.target.checked)}
                  className="h-4 w-4 accent-amber-500"
                />
                Require this teacher to change password on first login before
                accessing dashboard jobs
              </label>

              {role === "admin" && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Provide Jobs / Allowed Dashboard Modules (
                        {selectedPermissions.length})
                      </h3>
                      <p className="text-xs text-slate-500">
                        Select all school tasks this teacher is allowed to
                        perform after changing their password.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedPermissions([...ADMIN_PERMISSION_KEYS])
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        Select All
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedPermissions(["exam-results", "book-list"])
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        Exam Teacher Preset
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedPermissions([
                            "notices",
                            "events",
                            "gallery",
                            "facilities",
                          ])
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        Content Coordinator Preset
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedPermissions([])}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                      >
                        Clear
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {ADMIN_MODULES.map((mod) => {
                      const checked = selectedPermissions.includes(mod.key);
                      return (
                        <label
                          key={mod.key}
                          className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition ${
                            checked
                              ? "border-amber-400 bg-amber-50/70"
                              : "border-slate-200 bg-white hover:border-slate-300"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              togglePermission(
                                selectedPermissions,
                                setSelectedPermissions,
                                mod.key,
                              )
                            }
                            className="mt-0.5 h-4 w-4 accent-amber-500"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900">
                              {mod.title}
                            </p>
                            <p className="text-xs text-slate-500">
                              {mod.description}
                            </p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-xl bg-slate-900 px-6 py-3 text-sm font-bold text-white transition hover:bg-slate-800 disabled:opacity-60"
                >
                  {creating
                    ? "Creating Account..."
                    : "Create Account & Generate Password"}
                </button>
              </div>
            </form>
          </section>

          {/* Existing Accounts List */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  Admin &amp; Teacher Accounts
                </h2>
                <p className="mt-0.5 text-sm text-slate-500">
                  Update assigned jobs, deactivate accounts, or generate a new
                  password (which requires password change on next login).
                </p>
              </div>

              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, Login ID, or email..."
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-amber-500 sm:w-72"
              />
            </div>

            {loading ? (
              <p className="mt-6 text-sm text-slate-500">
                Loading accounts...
              </p>
            ) : filteredAdmins.length === 0 ? (
              <p className="mt-6 text-sm text-slate-500">
                No matching accounts found.
              </p>
            ) : (
              <div className="mt-5 space-y-4">
                {filteredAdmins.map((account) => {
                  const isSelf = account.id === currentAdminId;
                  const isEditing = editingId === account.id;

                  return (
                    <div
                      key={account.id}
                      className="rounded-2xl border border-slate-200 bg-slate-50/60 p-5"
                    >
                      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-bold text-slate-900">
                              {account.name}
                            </h3>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                                account.role === "superadmin"
                                  ? "bg-slate-900 text-amber-300"
                                  : "bg-sky-100 text-sky-800"
                              }`}
                            >
                              {account.role === "superadmin"
                                ? "Super Admin"
                                : "Teacher Admin"}
                            </span>
                            {isSelf && (
                              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                                You
                              </span>
                            )}
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                account.isActive
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-red-100 text-red-700"
                              }`}
                            >
                              {account.isActive ? "Active" : "Disabled"}
                            </span>
                            {account.mustChangePassword ? (
                              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                                Must Change Password
                              </span>
                            ) : (
                              <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                                Password Set
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600">
                            {account.designation && (
                              <span>Role: {account.designation}</span>
                            )}
                            {account.loginId && (
                              <span>
                                Login ID:{" "}
                                <strong className="font-mono text-slate-900">
                                  {account.loginId}
                                </strong>
                              </span>
                            )}
                            <span>Email: {account.email}</span>
                            <span>
                              Last login: {formatDateTime(account.lastLoginAt)}
                            </span>
                          </div>

                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {account.role === "superadmin" ? (
                              <span className="rounded-lg bg-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-800">
                                All School Modules &amp; Settings
                              </span>
                            ) : account.permissions.length > 0 ? (
                              account.permissions.map((perm) => (
                                <span
                                  key={perm}
                                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700"
                                >
                                  {getModuleByKey(perm)?.title ?? perm}
                                </span>
                              ))
                            ) : (
                              <span className="text-xs italic text-amber-700">
                                No jobs assigned yet
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              isEditing
                                ? setEditingId(null)
                                : startEditing(account)
                            }
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                          >
                            {isEditing ? "Cancel Edit" : "Edit Jobs & Details"}
                          </button>

                          {!isSelf && (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleResetPassword(account)}
                                className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                              >
                                Generate New Password
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setTaskAssignee(account.id);
                                  setActiveTab("tasks");
                                }}
                                className="rounded-lg border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-900 hover:bg-sky-100"
                              >
                                Assign Task
                              </button>

                              <button
                                type="button"
                                onClick={() => void handleDeleteAdmin(account)}
                                className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                              >
                                Delete
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {isEditing && (
                        <form
                          onSubmit={handleSaveEdit}
                          className="mt-5 space-y-4 rounded-xl border border-slate-200 bg-white p-4"
                        >
                          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            <div>
                              <label className="block text-xs font-semibold text-slate-700">
                                Name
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
                                Designation
                              </label>
                              <input
                                type="text"
                                value={editDesignation}
                                onChange={(e) =>
                                  setEditDesignation(e.target.value)
                                }
                                className={inputClass}
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-slate-700">
                                Login ID
                              </label>
                              <input
                                type="text"
                                value={editLoginId}
                                onChange={(e) =>
                                  setEditLoginId(e.target.value.toUpperCase())
                                }
                                className={`${inputClass} font-mono`}
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-slate-700">
                                Email
                              </label>
                              <input
                                type="email"
                                required
                                value={editEmail}
                                onChange={(e) => setEditEmail(e.target.value)}
                                className={inputClass}
                              />
                            </div>
                            {!isSelf && (
                              <>
                                <div>
                                  <label className="block text-xs font-semibold text-slate-700">
                                    Role
                                  </label>
                                  <select
                                    value={editRole}
                                    onChange={(e) =>
                                      setEditRole(e.target.value as AdminRole)
                                    }
                                    className={inputClass}
                                  >
                                    <option value="admin">Teacher Admin</option>
                                    <option value="superadmin">
                                      Super Admin
                                    </option>
                                  </select>
                                </div>
                                <label className="mt-6 flex items-center gap-2 text-sm font-medium text-slate-700">
                                  <input
                                    type="checkbox"
                                    checked={editActive}
                                    onChange={(e) =>
                                      setEditActive(e.target.checked)
                                    }
                                    className="h-4 w-4 accent-amber-500"
                                  />
                                  Account Active
                                </label>
                              </>
                            )}
                          </div>

                          {editRole === "admin" && (
                            <div>
                              <p className="text-xs font-bold uppercase tracking-wider text-slate-700">
                                Assigned Jobs ({editPermissions.length})
                              </p>
                              <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                {ADMIN_MODULES.map((mod) => (
                                  <label
                                    key={mod.key}
                                    className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={editPermissions.includes(
                                        mod.key,
                                      )}
                                      onChange={() =>
                                        togglePermission(
                                          editPermissions,
                                          setEditPermissions,
                                          mod.key,
                                        )
                                      }
                                      className="h-4 w-4 accent-amber-500"
                                    />
                                    {mod.title}
                                  </label>
                                ))}
                              </div>
                            </div>
                          )}

                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              disabled={savingEdit}
                              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60"
                            >
                              {savingEdit ? "Saving..." : "Save Changes"}
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Assign Task Card */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-xl font-bold text-slate-900">
              Assign a Job / Task to a Teacher
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Assigned tasks appear directly on the teacher&apos;s dashboard
              once they sign in and update their password.
            </p>

            <form onSubmit={handleCreateTask} className="mt-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                    Assign To *
                  </label>
                  <select
                    required
                    value={taskAssignee}
                    onChange={(e) => setTaskAssignee(e.target.value)}
                    className={inputClass}
                  >
                    {admins
                      .filter((a) => a.isActive)
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} ({a.loginId || a.email})
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                    Related Job / Module
                  </label>
                  <select
                    value={taskModule}
                    onChange={(e) => setTaskModule(e.target.value)}
                    className={inputClass}
                  >
                    {ADMIN_MODULES.map((mod) => (
                      <option key={mod.key} value={mod.key}>
                        {mod.title}
                      </option>
                    ))}
                    <option value="">General School Work</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                    Priority
                  </label>
                  <select
                    value={taskPriority}
                    onChange={(e) =>
                      setTaskPriority(e.target.value as TaskItem["priority"])
                    }
                    className={inputClass}
                  >
                    <option value="Low">Low</option>
                    <option value="Normal">Normal</option>
                    <option value="High">High</option>
                    <option value="Urgent">Urgent</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                    Due Date (Optional)
                  </label>
                  <input
                    type="date"
                    value={taskDueDate}
                    onChange={(e) => setTaskDueDate(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  Task Title *
                </label>
                <input
                  type="text"
                  required
                  maxLength={200}
                  placeholder="e.g. Upload Class X Half-Yearly Examination Results"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  Instructions / Details
                </label>
                <textarea
                  rows={3}
                  maxLength={2000}
                  placeholder="Explain what needs to be uploaded, checked, or published..."
                  value={taskDescription}
                  onChange={(e) => setTaskDescription(e.target.value)}
                  className={inputClass}
                />
              </div>

              {taskModule && (
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={grantModulePermission}
                    onChange={(e) => setGrantModulePermission(e.target.checked)}
                    className="h-4 w-4 accent-amber-500"
                  />
                  Automatically grant permission for{" "}
                  <strong>
                    {getModuleByKey(taskModule)?.title ?? taskModule}
                  </strong>{" "}
                  if the teacher does not already have it
                </label>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={creatingTask || admins.length === 0}
                  className="rounded-xl bg-slate-900 px-6 py-2.5 text-sm font-bold text-white transition hover:bg-slate-800 disabled:opacity-60"
                >
                  {creatingTask ? "Assigning..." : "Assign Task"}
                </button>
              </div>
            </form>
          </section>

          {/* Task List */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-bold text-slate-900">
                All Assigned Tasks ({filteredTasks.length})
              </h2>

              <div className="flex flex-wrap gap-2">
                <select
                  value={taskStatusFilter}
                  onChange={(e) => setTaskStatusFilter(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
                >
                  <option value="All">All Statuses</option>
                  <option value="Pending">Pending</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Completed">Completed</option>
                </select>

                <select
                  value={taskAssigneeFilter}
                  onChange={(e) => setTaskAssigneeFilter(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
                >
                  <option value="All">All Teachers</option>
                  {admins.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {filteredTasks.length === 0 ? (
              <div className="mt-5 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
                No tasks match your filter. Assign a task above to track teacher
                work.
              </div>
            ) : (
              <div className="mt-5 space-y-3">
                {filteredTasks.map((task) => {
                  const mod = task.permissionKey
                    ? getModuleByKey(task.permissionKey)
                    : undefined;
                  return (
                    <div
                      key={task.id}
                      className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:flex-row sm:items-center"
                    >
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-bold text-slate-800">
                            {task.priority}
                          </span>
                          {mod && (
                            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
                              {mod.title}
                            </span>
                          )}
                          {task.dueDate && (
                            <span className="text-xs text-slate-500">
                              Due: {task.dueDate}
                            </span>
                          )}
                        </div>
                        <h3 className="font-bold text-slate-900">
                          {task.title}
                        </h3>
                        {task.description && (
                          <p className="text-sm text-slate-600">
                            {task.description}
                          </p>
                        )}
                        <p className="text-xs text-slate-500">
                          Teacher:{" "}
                          <strong className="text-slate-800">
                            {task.assignedToName}
                          </strong>{" "}
                          ({task.assignedToLoginId})
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={task.status}
                          onChange={(e) =>
                            void handleUpdateTaskStatus(
                              task.id,
                              e.target.value as TaskItem["status"],
                            )
                          }
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
                        >
                          <option value="Pending">Pending</option>
                          <option value="In Progress">In Progress</option>
                          <option value="Completed">Completed</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => void handleDeleteTask(task.id)}
                          className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
