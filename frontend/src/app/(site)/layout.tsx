import { settings as published } from "@/lib/published";
import type { ReactNode } from "react";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { WebDesignRuntime } from "@/components/web-design-runtime";
import { WebsiteSettingsProvider } from "@/components/website-settings-provider";
import { getWebDesignState } from "@/lib/web-design";
import { buildThemeCssText } from "@/lib/web-design-schema";
import { getWebsiteSettings } from "@/lib/website-settings";

export const dynamic = "force-dynamic";

export default async function SiteLayout({
  children,
}: {
  children: ReactNode;
}) {
  const [settings, design] = await Promise.all([
    getWebsiteSettings(),
    getWebDesignState(),
  ]);
  const site = await published();
  if (site.maintenance)
    return (
      <main className="p-16 text-center">
        <h1>{site.school}</h1>Under maintenance ? {site.phone}
      </main>
    );
  const themeCss = buildThemeCssText(design.theme);

  return (
    <WebsiteSettingsProvider initialSettings={settings}>
      {themeCss ? (
        <style
          id="manual-web-design-theme"
          dangerouslySetInnerHTML={{ __html: themeCss }}
        />
      ) : null}
      <WebDesignRuntime initialDesign={design} />
      <div className="site-web-design-root flex min-h-screen flex-col bg-white">
        <SiteHeader />
        {site.banner && (
          <div className="bg-teal-800 p-2 text-center text-white">
            {site.banner}
          </div>
        )}
        <main className="flex-1">{children}</main>
        {["social", "map"].map((n) =>
          site[n]?.startsWith("https://") ? (
            <a key={n} href={site[n]} rel="noreferrer">
              {n}
            </a>
          ) : null,
        )}
        <SiteFooter />
      </div>
    </WebsiteSettingsProvider>
  );
}

export async function generateMetadata() {
  const s = await published();
  return {
    ...(s.seo ? { description: s.seo } : {}),
    ...(s.school ? { title: s.school } : {}),
    ...(s.logo?.startsWith("/") && !s.logo.startsWith("//")
      ? { icons: { icon: s.logo } }
      : {}),
  };
}
