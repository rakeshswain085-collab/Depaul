"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  DEFAULT_WEBSITE_SETTINGS,
  type WebsiteSettings,
} from "@/lib/website-settings-schema";

const WebsiteSettingsContext = createContext<WebsiteSettings>(
  DEFAULT_WEBSITE_SETTINGS,
);

export function WebsiteSettingsProvider({
  initialSettings,
  children,
}: {
  initialSettings: WebsiteSettings;
  children: ReactNode;
}) {
  const [liveSettings, setLiveSettings] = useState<WebsiteSettings | null>(
    null,
  );

  useEffect(() => {
    function handleUpdate(event: Event) {
      const custom = event as CustomEvent<WebsiteSettings>;
      if (custom.detail && typeof custom.detail === "object") {
        setLiveSettings(custom.detail);
      }
    }

    window.addEventListener("wd-settings-update", handleUpdate);
    return () => window.removeEventListener("wd-settings-update", handleUpdate);
  }, []);

  return (
    <WebsiteSettingsContext.Provider value={liveSettings ?? initialSettings}>
      {children}
    </WebsiteSettingsContext.Provider>
  );
}

export function useWebsiteSettings(): WebsiteSettings {
  return useContext(WebsiteSettingsContext);
}
