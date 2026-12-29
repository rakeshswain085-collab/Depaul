
"use client";

import { SiteImage } from "@/components/site-image-provider";
import { useWebsiteSettings } from "@/components/website-settings-provider";

type CrestProps = {
  className?: string;
  title?: string;
};

export function Crest({
  className = "h-16 w-16 sm:h-20 sm:w-20 lg:h-24 lg:w-24",
  title,
}: CrestProps) {
  const settings = useWebsiteSettings();
  const resolvedAlt = title ?? `${settings.logoName || settings.schoolName} Logo`;

  return (
    <SiteImage
      slot="schoolLogo"
      alt={resolvedAlt}
      className={`${className} shrink-0 object-contain`}
    />
  );
}