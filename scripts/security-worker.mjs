import pg from "pg";
import { pathToFileURL } from "node:url";
export async function advise(event, key, send = fetch) {
  if (event !== "login_limited") throw Error("Unknown event");
  const response = await send(
    "https://integrate.api.nvidia.com/v1/chat/completions",
    {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(12000),
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "nvidia/nemotron-3-ultra-550b-a55b",
        max_tokens: 256,
        stream: false,
        messages: [
          {
            role: "system",
            content:
              "Assess suspected login abuse. Return exactly one recommendation: REVIEW_LOGINS, REVIEW_LIMITS or MONITOR. No actions.",
          },
          { role: "user", content: event },
        ],
      }),
    },
  );
  if (!response.ok) throw Error("Unavailable");
  const data = await response.json(),
    answer = data.choices?.[0]?.message?.content?.trim();
  if (!["REVIEW_LOGINS", "REVIEW_LIMITS", "MONITOR"].includes(answer))
    throw Error("Untrusted output");
  return {
    answer,
    tokens: Number.isSafeInteger(data.usage?.total_tokens)
      ? data.usage.total_tokens
      : null,
  };
}
async function main() {
  const e = process.env,
    caps = [
      e.AI_MAX_CALL_MICRO_USD,
      e.AI_DAY_MICRO_USD,
      e.AI_MONTH_MICRO_USD,
    ].map(Number);
  if (
    e.AI_ENABLED !== "true" ||
    !e.NVIDIA_API_KEY ||
    !e.WORKER_DATABASE_URL ||
    caps.some((n) => !Number.isSafeInteger(n) || n <= 0)
  )
    return;
  const client = new pg.Client({
    connectionString: e.WORKER_DATABASE_URL,
    ssl: { rejectUnauthorized: true },
  });
  await client.connect();
  const run = async (sql, params) => (await client.query(sql, params)).rows[0];
  try {
    if (!(await run("select pg_try_advisory_lock(283493) as locked")).locked)
      return;
    const incident = await run(
      "select i.id,l.event from erp_incidents i join erp_log l on i.event_id=l.id where recommendation is null and state='Suspected' and l.event='login_limited' and i.at>now()-interval '24 hours' order by i.id desc limit 1",
    );
    if (!incident) return;
    await run("begin");
    const { id } = await run("select erp_reserve($1,$2,$3) id", caps);
    if (!id) {
      await run("rollback");
      return;
    }
    await run(
      "update erp_incidents set recommendation='Pending review' where id=$1",
      [incident.id],
    );
    await run("commit");
    let result;
    try {
      result = await advise(incident.event, e.NVIDIA_API_KEY);
    } catch {
      result = { answer: "Unavailable", tokens: null };
    }
    await run("begin");
    await run("update erp_usage set tokens=$2,outcome=$3 where id=$1", [
      id,
      result.tokens,
      result.answer === "Unavailable" ? "failed" : "complete",
    ]);
    await run("update erp_incidents set recommendation=$2 where id=$1", [
      incident.id,
      result.answer,
    ]);
    await run(
      "insert into erp_log(event,target) values('ai.recommendation',$1)",
      [incident.id + " " + result.answer],
    );
    await run("commit");
  } finally {
    await client.end();
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main().catch(() => {
    console.error("Security worker failed");
    process.exitCode = 1;
  });
