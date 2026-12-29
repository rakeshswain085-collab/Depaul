import { query } from "@/lib/database";
import { cache } from "react";

export const settings = cache(async (): Promise<Record<string, string>> => {
  try {
    return (
      (
        await query(
          "select data from erp_settings where published is not null order by published desc limit 1",
        )
      ).rows[0]?.data ?? {}
    );
  } catch {
    return {};
  }
});
