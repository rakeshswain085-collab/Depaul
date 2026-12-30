import { NextResponse, type NextRequest } from "next/server";
import { query } from "@/lib/database";
import {
  generateConnectorToken,
  logAccountingAudit,
  requireConnectorAuth,
} from "@/lib/accounting/auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await requireConnectorAuth(req);
  if (!auth.ok) return auth.response;

  const { plainToken, tokenHash } = generateConnectorToken();
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

  const ins = await query<{ id: string }>(
    `insert into accounting_connector_tokens (device_id, token_hash, expires_at)
     values ($1, $2, $3::timestamptz) returning id`,
    [auth.connector.deviceId, tokenHash, expiresAt],
  );

  await query(
    `update accounting_connector_tokens
     set revoked_at = now(), replaced_by_token_id = $1
     where id = $2`,
    [ins.rows[0].id, auth.connector.tokenId],
  );

  await logAccountingAudit({
    companyId: auth.connector.companyId,
    actorId: auth.connector.deviceId,
    actorName: auth.connector.deviceName,
    actorRole: "connector",
    action: "connector.token_rotated",
    entityType: "accounting_connector_tokens",
    entityId: ins.rows[0].id,
    correlationId: auth.correlationId,
  });

  return NextResponse.json(
    {
      success: true,
      accessToken: plainToken,
      tokenExpiresAt: expiresAt,
      correlationId: auth.correlationId,
    },
    { headers: { "x-correlation-id": auth.correlationId } },
  );
}
