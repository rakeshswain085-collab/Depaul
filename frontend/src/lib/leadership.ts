import "server-only";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { query } from "@/lib/database";
import { getMessages, type LeadershipMessage } from "@/lib/queries";

type Message = Pick<
  LeadershipMessage,
  "role" | "name" | "designation" | "heading" | "body"
>;
export const localMessages =
  process.env.NODE_ENV === "development" &&
  process.env.LOCAL_PRE_ERP_LOGIN === "true";
const directory = path.join(process.cwd(), ".local", "leadership");
const file = (role: Message["role"]) => path.join(directory, role + ".json");

export async function leadershipMessages() {
  const defaults = getMessages();
  try {
    const overrides: Message[] = localMessages
      ? await Promise.all(
          defaults.map(async (message) => {
            try {
              return JSON.parse(await readFile(file(message.role), "utf8"));
            } catch (error) {
              if ((error as NodeJS.ErrnoException).code === "ENOENT")
                return message;
              throw error;
            }
          }),
        )
      : (
          await query<Message>(
            "select role,name,designation,heading,body from public.leadership_messages",
          )
        ).rows;
    return {
      messages: defaults.map((m) => ({
        ...m,
        ...overrides.find((o) => o.role === m.role),
      })),
      ready: true,
    };
  } catch {
    return { messages: defaults, ready: false };
  }
}

export async function publishMessage(data: FormData, actor: string) {
  const role = data.get("role");
  if (role !== "chairman" && role !== "principal")
    throw Error("Unknown leader");
  const field = (key: string, max: number) => {
    const value = data.get(key);
    if (typeof value !== "string" || !value.trim() || value.length > max)
      throw Error("Invalid " + key);
    return value.trim();
  };
  const message: Message = {
    role,
    name: field("name", 120),
    designation: field("designation", 160),
    heading: field("heading", 200),
    body: field("body", 10000),
  };
  if (localMessages) {
    await mkdir(directory, { recursive: true });
    const temp = file(role) + "." + crypto.randomUUID();
    await writeFile(temp, JSON.stringify(message), { flag: "wx", mode: 0o600 });
    await rename(temp, file(role));
  } else {
    await query(
      `insert into public.leadership_messages(role,name,designation,heading,body,updated_by)
 values($1,$2,$3,$4,$5,$6) on conflict(role) do update set name=excluded.name,
 designation=excluded.designation,heading=excluded.heading,body=excluded.body,
 updated_by=excluded.updated_by,updated_at=now()`,
      [
        role,
        message.name,
        message.designation,
        message.heading,
        message.body,
        actor,
      ],
    );
  }
}
