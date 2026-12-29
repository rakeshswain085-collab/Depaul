import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { SiteImageProvider } from "@/components/site-image-provider";
import {
  getInitialSiteImages,
  getSchoolLogoMetadataUrl,
  getWebsiteSettings,
} from "@/lib/website-settings";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export async function generateMetadata(): Promise<Metadata> {
  const [settings, logoIconUrl] = await Promise.all([
    getWebsiteSettings(),
    getSchoolLogoMetadataUrl(),
  ]);
  const logoTitle = settings.logoName || settings.schoolName;
  const boardSuffix = /cbse|central board/i.test(settings.board)
    ? "CBSE Affiliated"
    : settings.board;

  return {
    title: {
      default: `${logoTitle} | ${boardSuffix}`,
      template: `%s | ${logoTitle}`,
    },
    description: `Official website of ${settings.schoolName} – ${settings.board} affiliated. Notices, events, gallery, leadership messages, admissions and official school information.`,
    keywords: [
      settings.schoolName,
      logoTitle,
      "CBSE school",
      "Senior Secondary School",
      "CBSE Senior Secondary",
    ],
    icons: {
      icon: logoIconUrl,
      shortcut: logoIconUrl,
      apple: logoIconUrl,
    },
  };
}

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  const initialImages = await getInitialSiteImages();

  return (
    <html lang="en">
      <body className="bg-slate-50 text-slate-900 antialiased">
        <SiteImageProvider initialImages={initialImages}>
          {children}
        </SiteImageProvider>
      </body>
    </html>
  );
}
