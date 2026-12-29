import { leadershipMessages } from "@/lib/leadership";
import { settings as published } from "@/lib/published";
import "server-only";

import { cache } from "react";
import { query } from "@/lib/database";
import {
  extractDisclosureLeaderNames,
  getMandatoryDisclosureContentRecord,
} from "@/lib/mandatory-disclosure-content";
import { publicStorageUrl } from "@/lib/storage";
import {
  DEFAULT_SITE_IMAGES,
  isSiteImageKey,
  type SiteImageKey,
} from "@/lib/site-images";
import {
  DEFAULT_WEBSITE_SETTINGS,
  normalizeWebsiteSettings,
  type WebsiteSettings,
} from "@/lib/website-settings-schema";

type WebsiteSettingsRow = {
  id: string;
  settings: Record<string, unknown> | null;
  updatedBy: string;
  updatedAt: Date | string;
};

type WebsiteSettingsRecord = {
  settings: WebsiteSettings;
  updatedAt: string | null;
  updatedBy: string;
};

type SiteImageMetaRow = {
  slot: string;
  storagePath: string;
  updatedAt: Date | string;
};

const CACHE_TTL_MS = 15_000;

declare global {
  var websiteSettingsCache:
    { fetchedAt: number; value: WebsiteSettingsRecord } | undefined;
  var websiteSettingsFetchPromise: Promise<WebsiteSettingsRecord> | undefined;
  var siteImagesCache:
    { fetchedAt: number; rows: SiteImageMetaRow[] } | undefined;
  var siteImagesFetchPromise: Promise<SiteImageMetaRow[]> | undefined;
}

export function invalidateWebsiteSettingsCache(): void {
  globalThis.websiteSettingsCache = undefined;
  globalThis.websiteSettingsFetchPromise = undefined;
}

export function invalidateSiteImagesCache(): void {
  globalThis.siteImagesCache = undefined;
  globalThis.siteImagesFetchPromise = undefined;
}

function hasNonEmptySetting(
  source: Record<string, unknown> | null | undefined,
  key: keyof WebsiteSettings,
): boolean {
  const val = source?.[key];
  return typeof val === "string" && val.trim().length > 0;
}

async function fetchWebsiteSettingsRecordUncached(): Promise<WebsiteSettingsRecord> {
  try {
    const { rows } = await query<WebsiteSettingsRow>(
      `select id, settings, updated_by as "updatedBy", updated_at as "updatedAt"
       from website_settings
       where id = 'default'
       limit 1`,
    );

    const row = rows[0];
    const rawSettings: Record<string, unknown> = row?.settings
      ? { ...row.settings }
      : {};

    if (
      !hasNonEmptySetting(rawSettings, "chairmanName") ||
      !hasNonEmptySetting(rawSettings, "principalName")
    ) {
      const disclosure = await getMandatoryDisclosureContentRecord();
      if (disclosure.hasStoredRow) {
        const names = extractDisclosureLeaderNames(disclosure.content);
        if (
          !hasNonEmptySetting(rawSettings, "chairmanName") &&
          names.chairmanName
        ) {
          rawSettings.chairmanName = names.chairmanName;
        }
        if (
          !hasNonEmptySetting(rawSettings, "principalName") &&
          names.principalName
        ) {
          rawSettings.principalName = names.principalName;
        }
      }
    }

    const record: WebsiteSettingsRecord = !row
      ? {
          settings: normalizeWebsiteSettings(rawSettings),
          updatedAt: null,
          updatedBy: "",
        }
      : {
          settings: normalizeWebsiteSettings(rawSettings),
          updatedAt: new Date(row.updatedAt).toISOString(),
          updatedBy: row.updatedBy ?? "",
        };

    globalThis.websiteSettingsCache = { fetchedAt: Date.now(), value: record };
    return record;
  } catch (error) {
    console.error("Unable to load website settings from PostgreSQL:", error);
    return {
      settings: DEFAULT_WEBSITE_SETTINGS,
      updatedAt: null,
      updatedBy: "",
    };
  }
}

export const getWebsiteSettingsRecord = cache(
  async (): Promise<WebsiteSettingsRecord> => {
    const cached = globalThis.websiteSettingsCache;
    if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
      return cached.value;
    }
    if (!globalThis.websiteSettingsFetchPromise) {
      globalThis.websiteSettingsFetchPromise =
        fetchWebsiteSettingsRecordUncached().finally(() => {
          globalThis.websiteSettingsFetchPromise = undefined;
        });
    }
    return globalThis.websiteSettingsFetchPromise;
  },
);

export async function syncLeaderNamesToWebsiteSettings({
  chairmanName,
  principalName,
  updatedBy,
}: {
  chairmanName?: string;
  principalName?: string;
  updatedBy: string;
}): Promise<void> {
  const trimmedChairman = chairmanName?.trim();
  const trimmedPrincipal = principalName?.trim();
  if (!trimmedChairman && !trimmedPrincipal) return;

  try {
    invalidateWebsiteSettingsCache();
    const current = await getWebsiteSettingsRecord();
    const nextSettings = normalizeWebsiteSettings({
      ...current.settings,
      ...(trimmedChairman ? { chairmanName: trimmedChairman } : {}),
      ...(trimmedPrincipal ? { principalName: trimmedPrincipal } : {}),
    });
    await saveWebsiteSettings(nextSettings, updatedBy);
  } catch (error) {
    console.error("Failed to sync leader names to website settings:", error);
  }
}

// Returns normalized public school settings (including social URLs)
export const getWebsiteSettings = cache(async (): Promise<WebsiteSettings> => {
  const { settings } = await getWebsiteSettingsRecord();
  const [{ messages }, site] = await Promise.all([
    leadershipMessages(),
    published(),
  ]);
  const result = { ...settings };
  for (const m of messages) {
    result[`${m.role}Name`] = m.name;
    result[`${m.role}Designation`] = m.designation;
    result[`${m.role}Heading`] = m.heading;
    result[`${m.role}Body`] = m.body;
  }
  return {
    ...result,
    schoolName: site.school || result.schoolName,
    address: site.address || result.address,
    phone: site.phone || result.phone,
    email: site.email || result.email,
  };
});

export async function saveWebsiteSettings(
  nextSettings: WebsiteSettings,
  updatedBy: string,
): Promise<{
  settings: WebsiteSettings;
  updatedAt: string;
  updatedBy: string;
}> {
  const { rows } = await query<WebsiteSettingsRow>(
    `insert into website_settings (id, settings, updated_by, updated_at)
     values ('default', $1::jsonb, $2, now())
     on conflict (id) do update
       set settings = excluded.settings,
           updated_by = excluded.updated_by,
           updated_at = now()
     returning id, settings, updated_by as "updatedBy", updated_at as "updatedAt"`,
    [JSON.stringify(nextSettings), updatedBy],
  );

  const saved = rows[0];
  const result = {
    settings: normalizeWebsiteSettings(saved.settings),
    updatedAt: new Date(saved.updatedAt).toISOString(),
    updatedBy: saved.updatedBy ?? updatedBy,
  };
  globalThis.websiteSettingsCache = { fetchedAt: Date.now(), value: result };
  globalThis.websiteSettingsFetchPromise = undefined;
  return result;
}

const getSiteImageRows = cache(async (): Promise<SiteImageMetaRow[]> => {
  const cached = globalThis.siteImagesCache;
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.rows;
  }
  if (!globalThis.siteImagesFetchPromise) {
    globalThis.siteImagesFetchPromise = (async () => {
      try {
        const { rows } = await query<SiteImageMetaRow>(
          `select slot, storage_path as "storagePath", updated_at as "updatedAt"
           from website_images`,
        );
        globalThis.siteImagesCache = { fetchedAt: Date.now(), rows };
        return rows;
      } catch {
        return [];
      } finally {
        globalThis.siteImagesFetchPromise = undefined;
      }
    })();
  }
  return globalThis.siteImagesFetchPromise;
});

export const getSchoolLogoMetadataUrl = cache(async (): Promise<string> => {
  try {
    const rows = await getSiteImageRows();
    const row = rows.find((item) => item.slot === "schoolLogo");
    if (!row?.storagePath) {
      return "/images/school-logo.png";
    }
    const baseUrl = publicStorageUrl("site-images", row.storagePath);
    const version = new Date(row.updatedAt).getTime();
    return Number.isFinite(version) ? `${baseUrl}?v=${version}` : baseUrl;
  } catch {
    return "/images/school-logo.png";
  }
});

export const getInitialSiteImages = cache(
  async (): Promise<Record<SiteImageKey, string>> => {
    const images: Record<SiteImageKey, string> = { ...DEFAULT_SITE_IMAGES };
    try {
      const rows = await getSiteImageRows();
      for (const row of rows) {
        if (isSiteImageKey(row.slot) && row.storagePath) {
          images[row.slot] = publicStorageUrl("site-images", row.storagePath);
        }
      }
      // Avoid broken default /images/school-campus.png 404 when homeHero isn't uploaded yet
      if (
        images.homeHero === DEFAULT_SITE_IMAGES.homeHero &&
        images.homeCampus !== DEFAULT_SITE_IMAGES.homeCampus
      ) {
        images.homeHero = images.homeCampus;
      }
    } catch {
      // Fall back to defaults on DB error
    }
    return images;
  },
);
