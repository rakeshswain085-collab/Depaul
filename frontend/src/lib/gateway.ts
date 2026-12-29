import "server-only";
import { isIP } from "node:net";
import { limit } from "./operations";
import { query } from "./database";

export function trustedSource(request: Request) {
  // Enable only when the ingress overwrites this header and prevents direct access.
  const header = process.env.TRUSTED_CLIENT_IP_HEADER;
  const value = header ? request.headers.get(header) : null;
  return value && isIP(value) ? value : null;
}
export async function acceptSource(request: Request, scope: string) {
  const source = trustedSource(request);
  if (!source) return !process.env.TRUSTED_CLIENT_IP_HEADER;
  const blocked = await query(
    "select 1 from erp_blocks where source=$1 and expires>now()",
    [source],
  );
  if (blocked.rowCount) return false;
  if (await limit(scope + "-ip", source, 25, 60)) return true;
  await query("insert into erp_log(event,source) values($1,$2)", [
    scope + "_limited",
    source,
  ]);
  return false;
}
export async function boundedJson(request: Request) {
  if (
    !request.headers
      .get("content-type")
      ?.toLowerCase()
      .startsWith("application/json")
  )
    throw Error("JSON only");
  const reader = request.body?.getReader();
  if (!reader) throw Error("No body");
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0,
    body = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 16384) {
      await reader.cancel();
      throw Error("Too large");
    }
    body += decoder.decode(value, { stream: true });
  }
  return JSON.parse(body + decoder.decode());
}
