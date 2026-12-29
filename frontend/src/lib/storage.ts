import "server-only";
import { readFile, unlink } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { existsSync } from "node:fs";
import { query } from "@/lib/database";

const LOCAL_MIME_TYPES: Record<string, string> = {
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".avif": "image/avif",
  ".pdf": "application/pdf",
};

declare global {
  // eslint-disable-next-line no-var
  var appStorageTablePromise: Promise<void> | undefined;
}

const baseUrl = () => {
  const value = process.env.SUPABASE_URL;
  if (!value) throw new Error("SUPABASE_URL is missing from the server environment.");
  return value.replace(/\/$/, "");
};

const hasSupabaseServiceKey = () =>
  Boolean(process.env.SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());

const key = () => {
  const value = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!value) throw new Error("SUPABASE_SERVICE_ROLE_KEY is missing from the server environment.");
  return value;
};

const headers = () => ({ authorization: `Bearer ${key()}`, apikey: key() });
const objectUrl = (bucket: string, path: string) =>
  `${baseUrl()}/storage/v1/object/${bucket}/${path.split("/").map(encodeURIComponent).join("/")}`;

function normalizeBucketAndPath(bucket: string, objectPath: string) {
  if (bucket==="."||bucket===".."||!/^[a-z0-9._-]+$/i.test(bucket)) {
    throw new Error("Invalid storage bucket.");
  }

  const segments = objectPath
    .split(/[\\/]+/)
    .map((segment) => segment.trim())
    .filter(Boolean);

  if (
    segments.length === 0 ||
    segments.some((segment) => segment === "." || segment === ".." || segment.includes("\0"))
  ) {
    throw new Error("Invalid storage file path.");
  }

  return {
    bucket,
    segments,
    normalizedPath: segments.join("/"),
  };
}

function getLocalStorageRoot() {
  const frontendCandidate = resolve(process.cwd(), "frontend");
  if (
    existsSync(resolve(frontendCandidate, "package.json")) &&
    !existsSync(resolve(process.cwd(), "next.config.ts"))
  ) {
    return resolve(frontendCandidate, ".local-storage");
  }
  return resolve(process.cwd(), ".local-storage");
}

function resolveLocalPath(bucket: string, objectPath: string) {
  const { segments } = normalizeBucketAndPath(bucket, objectPath);
  const root = getLocalStorageRoot();
  const bucketRoot = resolve(root, bucket);
  const target = resolve(bucketRoot, ...segments);

  if (!target.startsWith(`${bucketRoot}${sep}`)) {
    throw new Error("Invalid storage file location.");
  }

  return target;
}

function inferContentType(filePath: string) {
  return LOCAL_MIME_TYPES[extname(filePath).toLowerCase()] ?? "application/octet-stream";
}



async function readPostgresStorageFile(bucket: string, objectPath: string) {
  const { normalizedPath } = normalizeBucketAndPath(bucket, objectPath);
  const { rows } = await query<{ contentType: string; data: Buffer }>(
    `select content_type as "contentType", data
     from app_storage_objects
     where bucket = $1 and object_path = $2
     limit 1`,
    [bucket, normalizedPath],
  );
  const row = rows[0];
  if (!row) return null;

  const bytes = Uint8Array.from(row.data);
  return new Response(bytes, {
    status: 200,
    headers: {
      "content-type": row.contentType || inferContentType(normalizedPath),
      "content-length": String(bytes.byteLength),
    },
  });
}

async function readDiskStorageFile(bucket: string, objectPath: string) {
  const target = resolveLocalPath(bucket, objectPath);
  try {
    const buffer = await readFile(target);
    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "content-type": inferContentType(target),
        "content-length": String(buffer.byteLength),
      },
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === "ENOENT") {
      return null;
    }
    throw error;
  }
}

export async function readLocalStorageFile(bucket: string, path: string) {
  const dbFile = await readPostgresStorageFile(bucket, path).catch((error:unknown)=>{
 if((error as {code?:string}).code==="42P01")return null
 throw error
 });
  if (dbFile) return dbFile;

  const diskFile = await readDiskStorageFile(bucket, path);
  if (diskFile) return diskFile;

  if (hasSupabaseServiceKey()) {
    const { normalizedPath } = normalizeBucketAndPath(bucket, path);
    const response = await fetch(objectUrl(bucket, normalizedPath), {
      headers: headers(),
    });
    if (response.ok) return response;
  }

  return null;
}

export async function uploadStorageFile(
  bucket: string,
  path: string,
  body: BodyInit,
  contentType: string,
) {
  const { normalizedPath } = normalizeBucketAndPath(bucket, path);

  if (!hasSupabaseServiceKey()) {
    const buffer = Buffer.from(await new Response(body).arrayBuffer());
    await query(
      `insert into app_storage_objects (bucket, object_path, content_type, data, size_bytes, updated_at)
       values ($1, $2, $3, $4, $5, now())
       on conflict (bucket, object_path) do update
       set content_type = excluded.content_type,
           data = excluded.data,
           size_bytes = excluded.size_bytes,
           updated_at = excluded.updated_at`,
      [
        bucket,
        normalizedPath,
        contentType || inferContentType(normalizedPath),
        buffer,
        buffer.byteLength,
      ],
    );
    return;
  }

  const response = await fetch(objectUrl(bucket, normalizedPath), {
    method: "POST",
    headers: { ...headers(), "content-type": contentType, "x-upsert": "true" },
    body,
  });
  if (!response.ok) throw new Error(`Unable to upload file: ${await response.text()}`);
}

export async function downloadStorageFile(bucket: string, path: string) {
  const { normalizedPath } = normalizeBucketAndPath(bucket, path);

  if (hasSupabaseServiceKey()) {
    const response = await fetch(objectUrl(bucket, normalizedPath), {
      headers: headers(),
    });
    if (response.ok) return response;
  }

  const dbFile = await readPostgresStorageFile(bucket, normalizedPath);
  if (dbFile) return dbFile;

  return readDiskStorageFile(bucket, normalizedPath);
}

export async function deleteStorageFile(bucket: string, path: string) {
  const { normalizedPath } = normalizeBucketAndPath(bucket, path);

  if (hasSupabaseServiceKey()) {
    const response = await fetch(`${baseUrl()}/storage/v1/object/${bucket}`, {
      method: "DELETE",
      headers: { ...headers(), "content-type": "application/json" },
      body: JSON.stringify({ prefixes: [normalizedPath] }),
    });
    if (!response.ok) throw new Error(`Unable to delete file: ${await response.text()}`);
  }

  await query(
    `delete from app_storage_objects where bucket = $1 and object_path = $2`,
    [bucket, normalizedPath],
  );

  try {
    const target = resolveLocalPath(bucket, normalizedPath);
    await unlink(target);
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code !== "ENOENT") {
      throw error;
    }
  }
}

export function publicStorageUrl(bucket: string, path: string) {
  const { normalizedPath } = normalizeBucketAndPath(bucket, path);
  const encodedPath = normalizedPath.split("/").map(encodeURIComponent).join("/");
  if (!hasSupabaseServiceKey()) {
    return `/api/local-storage/${encodeURIComponent(bucket)}/${encodedPath}`;
  }
  return `${baseUrl()}/storage/v1/object/public/${bucket}/${encodedPath}`;
}

export async function signedStorageUrl(bucket: string, path: string, expiresIn = 300) {
  const { normalizedPath } = normalizeBucketAndPath(bucket, path);
  if (!hasSupabaseServiceKey()) {
    return publicStorageUrl(bucket, normalizedPath);
  }

  const response = await fetch(
    `${baseUrl()}/storage/v1/object/sign/${bucket}/${normalizedPath.split("/").map(encodeURIComponent).join("/")}`,
    {
      method: "POST",
      headers: { ...headers(), "content-type": "application/json" },
      body: JSON.stringify({ expiresIn }),
    },
  );
  if (!response.ok) throw new Error(`Unable to sign file URL: ${await response.text()}`);
  const result = (await response.json()) as { signedURL: string };
  return `${baseUrl()}/storage/v1${result.signedURL}`;
}
