import "server-only";

import { cache } from "react";
import { query } from "@/lib/database";
import {
  DEFAULT_WEB_DESIGN_STATE,
  normalizeWebDesignState,
  type WebDesignState,
} from "@/lib/web-design-schema";

type WebDesignRow = {
  id: string;
  design: Record<string, unknown> | null;
  updatedBy: string;
  updatedAt: Date | string;
};

type WebDesignRecord = {
  design: WebDesignState;
  updatedAt: string | null;
  updatedBy: string;
};

const CACHE_TTL_MS = 15_000;

declare global {
  var webDesignCache:
    | { fetchedAt: number; value: WebDesignRecord }
    | undefined;
  var webDesignFetchPromise: Promise<WebDesignRecord> | undefined;
}

export function invalidateWebDesignCache(): void {
  globalThis.webDesignCache = undefined;
  globalThis.webDesignFetchPromise = undefined;
}

async function fetchWebDesignRecordUncached(): Promise<WebDesignRecord> {
  try {
    const { rows } = await query<WebDesignRow>(
      `select id, design, updated_by as "updatedBy", updated_at as "updatedAt"
       from web_design_state
       where id = 'default'
       limit 1`,
    );

    const row = rows[0];
    const record: WebDesignRecord = !row
      ? {
          design: DEFAULT_WEB_DESIGN_STATE,
          updatedAt: null,
          updatedBy: "",
        }
      : {
          design: normalizeWebDesignState(row.design),
          updatedAt: new Date(row.updatedAt).toISOString(),
          updatedBy: row.updatedBy ?? "",
        };

    globalThis.webDesignCache = { fetchedAt: Date.now(), value: record };
    return record;
  } catch (error) {
    console.error("Unable to load web design state from PostgreSQL:", error);
    return {
      design: DEFAULT_WEB_DESIGN_STATE,
      updatedAt: null,
      updatedBy: "",
    };
  }
}

export const getWebDesignRecord = cache(
  async (): Promise<WebDesignRecord> => {
    const cached = globalThis.webDesignCache;
    if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
      return cached.value;
    }
    if (!globalThis.webDesignFetchPromise) {
      globalThis.webDesignFetchPromise = fetchWebDesignRecordUncached().finally(
        () => {
          globalThis.webDesignFetchPromise = undefined;
        },
      );
    }
    return globalThis.webDesignFetchPromise;
  },
);

export const getWebDesignState = cache(async (): Promise<WebDesignState> => {
  const { design } = await getWebDesignRecord();
  return design;
});

export async function saveWebDesignState(
  nextDesign: WebDesignState,
  updatedBy: string,
): Promise<{
  design: WebDesignState;
  updatedAt: string;
  updatedBy: string;
}> {
  const normalized = normalizeWebDesignState(nextDesign);
  const { rows } = await query<WebDesignRow>(
    `insert into web_design_state (id, design, updated_by, updated_at)
     values ('default', $1::jsonb, $2, now())
     on conflict (id) do update
       set design = excluded.design,
           updated_by = excluded.updated_by,
           updated_at = now()
     returning id, design, updated_by as "updatedBy", updated_at as "updatedAt"`,
    [JSON.stringify(normalized), updatedBy],
  );

  const saved = rows[0];
  const result = {
    design: normalizeWebDesignState(saved.design),
    updatedAt: new Date(saved.updatedAt).toISOString(),
    updatedBy: saved.updatedBy ?? updatedBy,
  };
  globalThis.webDesignCache = { fetchedAt: Date.now(), value: result };
  globalThis.webDesignFetchPromise = undefined;
  return result;
}
