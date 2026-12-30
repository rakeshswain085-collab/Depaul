import { NextRequest, NextResponse } from "next/server";
import {
  destroyAdminSession,
  invalidateAdminAuthCache,
  requireAdminAuthorization,
} from "@/lib/auth";
import { query } from "@/lib/database";
import {
  ALLOWED_AI_PROVIDERS,
  ALLOWED_DEEPSEEK_MODELS,
  ALLOWED_NVIDIA_MODELS,
  autoHealTamperedContent,
  blockIpAddress,
  getSecurityAiPublicStatus,
  isLoopbackIp,
  listBlockedIps,
  runAiDefenseCycle,
  runFastLockdown,
  saveSecurityAiConfig,
  unblockIpAddress,
  verifyDeepSeekApiKey,
  verifyNvidiaApiKey,
  type AiProviderPreference,
  type AllowedDeepSeekModel,
  type AllowedNvidiaModel,
} from "@/lib/security-ai";
import {
  getClientRequestMeta,
  invalidateSecurityAuditCache,
  logSecurityEvent,
  runSecurityAudit,
} from "@/lib/security-audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function errorResponse(error: string, status = 400) {
  return NextResponse.json(
    { success: false, error },
    { status, headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}

async function loadSecurityBundle(forceRefresh = true) {
  const [report, aiStatus, blockedIps] = await Promise.all([
    runSecurityAudit({ forceRefresh }),
    getSecurityAiPublicStatus(),
    listBlockedIps(),
  ]);
  return { report, aiStatus, blockedIps };
}

export async function GET() {
  try {
    const auth = await requireAdminAuthorization("superadmin");
    if (!auth.ok) return auth.response;

    const bundle = await loadSecurityBundle();
    return NextResponse.json(
      { success: true, ...bundle },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (error) {
    console.error("GET /api/admin/security failed:", error);
    return errorResponse("Unable to run security & breach audit.", 500);
  }
}

export async function POST(request: NextRequest) {
  const meta = getClientRequestMeta(request);
  try {
    const auth = await requireAdminAuthorization("superadmin");
    if (!auth.ok) return auth.response;

    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const action = typeof body.action === "string" ? body.action : "scan";
    const actor = auth.admin.loginId || auth.admin.email;

    if (action === "scan") {
      const [report, aiStatus, blockedIps] = await Promise.all([
        runSecurityAudit({ forceRefresh: true }),
        getSecurityAiPublicStatus(),
        listBlockedIps(),
      ]);
      await logSecurityEvent({
        eventType: "SECURITY_SCAN",
        severity: report.status === "critical" ? "high" : "info",
        actor,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        path: meta.path,
        summary: `Full security & breach scan completed (Score: ${report.overallScore}/100, ${report.summary.critical} critical, ${report.summary.warnings} warning)`,
        resolved: true,
      });
      return NextResponse.json({
        success: true,
        report,
        aiStatus,
        blockedIps,
        message: `Security & breach scan completed. Score: ${report.overallScore}/100.`,
      });
    }

    if (action === "save-ai-config") {
      const rawDeepSeekKey =
        typeof body.deepseekApiKey === "string"
          ? body.deepseekApiKey.trim()
          : "";
      const clearDeepSeekKey = Boolean(body.clearDeepSeekKey);
      const requestedDeepSeekModel =
        typeof body.deepSeekModel === "string" &&
        (ALLOWED_DEEPSEEK_MODELS as readonly string[]).includes(
          body.deepSeekModel,
        )
          ? (body.deepSeekModel as AllowedDeepSeekModel)
          : undefined;

      const rawNvidiaKey =
        typeof body.nvidiaApiKey === "string"
          ? body.nvidiaApiKey.trim()
          : "";
      const clearNvidiaKey = Boolean(body.clearNvidiaKey);
      const requestedNvidiaModel =
        typeof body.nvidiaModel === "string" &&
        (ALLOWED_NVIDIA_MODELS as readonly string[]).includes(body.nvidiaModel)
          ? (body.nvidiaModel as AllowedNvidiaModel)
          : undefined;

      const requestedProvider =
        typeof body.preferredProvider === "string" &&
        (ALLOWED_AI_PROVIDERS as readonly string[]).includes(
          body.preferredProvider,
        )
          ? (body.preferredProvider as AiProviderPreference)
          : undefined;

      if (rawDeepSeekKey) {
        if (rawDeepSeekKey.length < 15 || rawDeepSeekKey.length > 300) {
          return errorResponse("Enter a valid DeepSeek API key.");
        }
        const check = await verifyDeepSeekApiKey(rawDeepSeekKey);
        if (!check.ok) {
          return errorResponse(
            `DeepSeek API key verification failed: ${check.error || "Invalid key"}`,
          );
        }
      }

      if (rawNvidiaKey) {
        if (rawNvidiaKey.length < 15 || rawNvidiaKey.length > 300) {
          return errorResponse("Enter a valid NVIDIA NIM API key.");
        }
        const check = await verifyNvidiaApiKey(
          rawNvidiaKey,
          requestedNvidiaModel ?? "nvidia/nemotron-3-ultra-550b-a55b",
        );
        if (!check.ok) {
          return errorResponse(
            `NVIDIA NIM API key verification failed: ${check.error || "Invalid key"}`,
          );
        }
      }

      const aiStatus = await saveSecurityAiConfig({
        deepseekApiKey: rawDeepSeekKey || undefined,
        clearDeepSeekKey,
        deepSeekModel: requestedDeepSeekModel,
        nvidiaApiKey: rawNvidiaKey || undefined,
        clearNvidiaKey,
        nvidiaModel: requestedNvidiaModel,
        preferredProvider: requestedProvider,
        autoDefendEnabled:
          typeof body.autoDefendEnabled === "boolean"
            ? body.autoDefendEnabled
            : undefined,
        autoBlockIpEnabled:
          typeof body.autoBlockIpEnabled === "boolean"
            ? body.autoBlockIpEnabled
            : undefined,
        autoHealContentEnabled:
          typeof body.autoHealContentEnabled === "boolean"
            ? body.autoHealContentEnabled
            : undefined,
        autoLockSuspiciousAdmin:
          typeof body.autoLockSuspiciousAdmin === "boolean"
            ? body.autoLockSuspiciousAdmin
            : undefined,
        updatedBy: auth.admin.name || actor,
      });

      const changeNotes: string[] = [];
      if (clearNvidiaKey) changeNotes.push("removed NVIDIA NIM key");
      else if (rawNvidiaKey)
        changeNotes.push(
          `saved & verified NVIDIA NIM key (${aiStatus.nvidiaModel})`,
        );
      if (clearDeepSeekKey) changeNotes.push("removed DeepSeek key");
      else if (rawDeepSeekKey)
        changeNotes.push(
          `saved & verified DeepSeek key (${aiStatus.deepSeekModel})`,
        );
      if (changeNotes.length === 0) {
        changeNotes.push(
          `updated AI Auto-Defense settings (provider: ${aiStatus.preferredProvider})`,
        );
      }

      await logSecurityEvent({
        eventType: "AI_CONFIG_UPDATED",
        severity: "info",
        actor,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        path: meta.path,
        summary: `${auth.admin.name} ${changeNotes.join(", ")}`,
        resolved: true,
      });

      const savedProviders = [
        rawNvidiaKey ? "NVIDIA NIM" : "",
        rawDeepSeekKey ? "DeepSeek" : "",
      ].filter(Boolean);
      const removedProviders = [
        clearNvidiaKey ? "NVIDIA NIM" : "",
        clearDeepSeekKey ? "DeepSeek" : "",
      ].filter(Boolean);

      const bundle = await loadSecurityBundle();
      return NextResponse.json({
        success: true,
        ...bundle,
        aiStatus,
        message:
          savedProviders.length > 0
            ? `Verified and encrypted ${savedProviders.join(" & ")} API key(s). AI Auto-Defense is active.`
            : removedProviders.length > 0
              ? `Removed stored ${removedProviders.join(" & ")} API key(s).`
              : "AI Auto-Defense settings saved.",
      });
    }

    if (action === "ai-defend") {
      const result = await runAiDefenseCycle({
        actor: auth.admin.name || actor,
        runAi: true,
        forceHeal: true,
      });
      const blockedIps = await listBlockedIps();
      return NextResponse.json({
        success: true,
        report: result.report,
        aiStatus: result.aiStatus,
        blockedIps,
        executedDefenses: result.executedDefenses,
        message:
          result.executedDefenses.length > 0
            ? `AI Auto-Defense executed ${result.executedDefenses.length} action(s) and updated security assessment.`
            : result.aiStatus.lastAiAnalysis?.headline ||
              "AI Defense scan completed.",
      });
    }

    if (action === "fast-lockdown") {
      const result = await runFastLockdown(auth.admin.name || actor);
      return NextResponse.json({
        success: true,
        report: result.report,
        aiStatus: result.aiStatus,
        blockedIps: result.blockedIps,
        actionsExecuted: result.actionsExecuted,
        message:
          result.actionsExecuted.length > 0
            ? `Fast Lockdown complete (${result.actionsExecuted.length} defense & healing actions applied). Score: ${result.report.overallScore}/100.`
            : `Fast Lockdown verified clean site. Score: ${result.report.overallScore}/100.`,
      });
    }

    if (action === "auto-heal") {
      const healed = await autoHealTamperedContent(auth.admin.name || actor);
      const bundle = await loadSecurityBundle();
      return NextResponse.json({
        success: true,
        ...bundle,
        message:
          healed.healedCount > 0
            ? `Automatically corrected ${healed.healedCount} tampered/suspicious item(s).`
            : "No tampered content or unsafe links needed correction.",
      });
    }

    if (action === "block-ip") {
      const ipAddress =
        typeof body.ipAddress === "string" ? body.ipAddress.trim() : "";
      const reason =
        typeof body.reason === "string" && body.reason.trim()
          ? body.reason.trim()
          : "Manually blocked by Super Admin";
      if (!ipAddress || !/^[0-9a-fA-F:.]{3,64}$/.test(ipAddress)) {
        return errorResponse("Enter a valid IPv4 or IPv6 address.");
      }
      if (isLoopbackIp(ipAddress)) {
        return errorResponse("Loopback localhost IP cannot be blocked.");
      }

      await blockIpAddress({
        ipAddress,
        reason,
        source: "manual",
        blockedBy: auth.admin.name || actor,
        durationHours: null,
      });
      await logSecurityEvent({
        eventType: "AI_IP_BLOCKED",
        severity: "warning",
        actor,
        ipAddress,
        summary: `${auth.admin.name} blocked IP ${ipAddress}: ${reason}`,
        resolved: true,
      });

      const bundle = await loadSecurityBundle();
      return NextResponse.json({
        success: true,
        ...bundle,
        message: `IP ${ipAddress} blocked.`,
      });
    }

    if (action === "unblock-ip") {
      const ipAddress =
        typeof body.ipAddress === "string" ? body.ipAddress.trim() : "";
      if (!ipAddress) return errorResponse("IP address is required.");
      await unblockIpAddress(ipAddress);
      await logSecurityEvent({
        eventType: "AI_IP_UNBLOCKED",
        severity: "info",
        actor,
        ipAddress,
        summary: `${auth.admin.name} unblocked IP ${ipAddress}`,
        resolved: true,
      });

      const bundle = await loadSecurityBundle();
      return NextResponse.json({
        success: true,
        ...bundle,
        message: `IP ${ipAddress} unblocked.`,
      });
    }

    if (action === "resolve-event") {
      const eventId =
        typeof body.eventId === "string" ? body.eventId.trim() : "";
      if (!eventId) return errorResponse("Event ID is required.");

      await query(
        `update security_events
         set resolved = true,
             resolved_by = $1,
             resolved_at = now()
         where id = $2`,
        [auth.admin.name || actor, eventId],
      );

      const bundle = await loadSecurityBundle();
      return NextResponse.json({
        success: true,
        ...bundle,
        message: "Security alert marked as resolved.",
      });
    }

    if (action === "resolve-all") {
      await query(
        `update security_events
         set resolved = true,
             resolved_by = $1,
             resolved_at = now()
         where resolved = false`,
        [auth.admin.name || actor],
      );

      const bundle = await loadSecurityBundle();
      return NextResponse.json({
        success: true,
        ...bundle,
        message: "All unresolved security alerts marked as resolved.",
      });
    }

    if (action === "revoke-sessions") {
      const scope = typeof body.scope === "string" ? body.scope : "others";
      const targetAdminId =
        typeof body.targetAdminId === "string" ? body.targetAdminId.trim() : "";

      if (targetAdminId) {
        await query(
          "update admins set session_valid_after = now(), updated_at = now() where id = $1",
          [targetAdminId],
        );
        invalidateAdminAuthCache(targetAdminId);
        invalidateSecurityAuditCache();
        await logSecurityEvent({
          eventType: "SESSION_REVOKED",
          severity: "warning",
          actor,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          path: meta.path,
          summary: `${auth.admin.name} revoked active sessions for account ${targetAdminId}`,
          resolved: true,
        });
        if (targetAdminId === auth.admin.id) {
          await destroyAdminSession();
          return NextResponse.json({
            success: true,
            signedOutSelf: true,
            message: "Your sessions were signed out. Redirecting to login...",
          });
        }
        const bundle = await loadSecurityBundle();
        return NextResponse.json({
          success: true,
          ...bundle,
          message: "Active sessions revoked for selected account.",
        });
      }

      if (scope === "all") {
        await query(
          "update admins set session_valid_after = now(), updated_at = now()",
        );
        invalidateAdminAuthCache();
        invalidateSecurityAuditCache();
        await logSecurityEvent({
          eventType: "SESSION_REVOKED",
          severity: "high",
          actor,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          path: meta.path,
          summary: `${auth.admin.name} triggered Emergency Sign Out for ALL admin accounts`,
          resolved: true,
        });
        await destroyAdminSession();
        return NextResponse.json({
          success: true,
          signedOutSelf: true,
          message:
            "All admin sessions signed out everywhere. Please sign in again.",
        });
      }

      await query(
        "update admins set session_valid_after = now(), updated_at = now() where id <> $1",
        [auth.admin.id],
      );
      invalidateAdminAuthCache();
      invalidateSecurityAuditCache();
      await logSecurityEvent({
        eventType: "SESSION_REVOKED",
        severity: "warning",
        actor,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        path: meta.path,
        summary: `${auth.admin.name} revoked active sessions for all other admin accounts`,
        resolved: true,
      });

      const bundle = await loadSecurityBundle();
      return NextResponse.json({
        success: true,
        ...bundle,
        message: "All other admin sessions were signed out immediately.",
      });
    }

    if (action === "toggle-admin-lock") {
      const targetAdminId =
        typeof body.targetAdminId === "string" ? body.targetAdminId.trim() : "";
      const lock = Boolean(body.lock);
      if (!targetAdminId) return errorResponse("Target admin ID is required.");
      if (targetAdminId === auth.admin.id && lock) {
        return errorResponse("You cannot lock your own Super Admin account.");
      }

      await query(
        `update admins
         set is_active = $1,
             session_valid_after = case when $1 = false then now() else session_valid_after end,
             updated_at = now()
         where id = $2`,
        [!lock, targetAdminId],
      );
      invalidateAdminAuthCache(targetAdminId);
      invalidateSecurityAuditCache();

      await logSecurityEvent({
        eventType: "ADMIN_UPDATED",
        severity: lock ? "high" : "info",
        actor,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        path: meta.path,
        summary: `${auth.admin.name} ${lock ? "locked & revoked sessions for" : "unlocked"} admin ${targetAdminId}`,
        resolved: true,
      });

      const bundle = await loadSecurityBundle();
      return NextResponse.json({
        success: true,
        ...bundle,
        message: lock
          ? "Account locked and active sessions terminated."
          : "Account unlocked and reactivated.",
      });
    }

    return errorResponse("Unsupported security action.");
  } catch (error) {
    console.error("POST /api/admin/security failed:", error);
    return errorResponse("Security action failed.", 500);
  }
}
