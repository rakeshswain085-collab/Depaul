import { NextResponse, type NextRequest } from "next/server";
import { getCurrentAdmin } from "@/lib/auth";
import {
  createSystemSnapshot,
  listSystemSnapshots,
  rollbackToSnapshot,
} from "@/lib/backup-manager";
import { enforceRateLimit, verifyServerApiKey } from "@/lib/server-api-guard";

export const dynamic = "force-dynamic";

async function authorizeBackupAccess(req: NextRequest): Promise<{ ok: boolean; actor: string }> {
  if (verifyServerApiKey(req, "JOB_WORKER_SECRET")) {
    return { ok: true, actor: "automated-backup-scheduler" };
  }
  const admin = await getCurrentAdmin(true);
  if (admin && admin.role === "superadmin") {
    return { ok: true, actor: admin.name || admin.email };
  }
  return { ok: false, actor: "" };
}

export async function GET(req: NextRequest) {
  const limited = await enforceRateLimit(req, "system_backups_list", 20, 60);
  if (limited) return limited;

  const auth = await authorizeBackupAccess(req);
  if (!auth.ok) {
    return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
  }

  const snapshots = await listSystemSnapshots();
  return NextResponse.json({ success: true, snapshots });
}

export async function POST(req: NextRequest) {
  const limited = await enforceRateLimit(req, "system_backups_write", 10, 60);
  if (limited) return limited;

  const auth = await authorizeBackupAccess(req);
  if (!auth.ok) {
    return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    action?: "create" | "rollback";
    label?: string;
    snapshotId?: string;
  };

  try {
    if (body.action === "rollback") {
      if (!body.snapshotId) {
        return NextResponse.json({ success: false, error: "snapshotId is required." }, { status: 400 });
      }
      const res = await rollbackToSnapshot(body.snapshotId, auth.actor);
      return NextResponse.json(res);
    }

    const meta = await createSystemSnapshot(
      body.label?.trim() || "scheduled-auto-backup",
      auth.actor,
    );
    return NextResponse.json({ success: true, snapshot: meta }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "Backup or rollback operation failed.",
      },
      { status: 500 },
    );
  }
}
