import { existsSync } from "fs";
import { join } from "path";
import { useMemo } from "react";
import { getPreferenceValues } from "@raycast/api";
import { useSQL } from "@raycast/utils";
import { ASIDE_USER_DATA_DIR } from "./constants";
import type { HistoryEntry } from "./types";

interface HistoryRow {
  id: number;
  url: string;
  title: string;
  lastVisitedAt: string;
}

function historyDbPath(): string {
  const { profile } = getPreferenceValues<Preferences>();
  return join(ASIDE_USER_DATA_DIR, profile || "Default", "History");
}

// Chromium stores `last_visit_time` as microseconds since 1601. Convert to ISO-8601 UTC.
const TIME_EXPR =
  "strftime('%Y-%m-%dT%H:%M:%SZ', last_visit_time / 1000000 + (strftime('%s', '1601-01-01')), 'unixepoch')";

function buildQuery(searchText: string, limit: number): string {
  const terms = searchText
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((term) => term.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_").replace(/'/g, "''"));

  const where = terms.length
    ? `WHERE last_visit_time > 0 AND ${terms.map((term) => `(url LIKE '%${term}%' ESCAPE '\\' OR title LIKE '%${term}%' ESCAPE '\\')`).join(" AND ")}`
    : "WHERE last_visit_time > 0";

  return `
    SELECT id, url, title, ${TIME_EXPR} AS lastVisitedAt
    FROM urls
    ${where}
    ORDER BY last_visit_time DESC
    LIMIT ${Math.max(1, Math.floor(limit))};
  `;
}

/** Search the configured Aside profile without an extension-managed history cache. */
export function useHistorySearch(searchText: string, limit = 25) {
  const dbPath = historyDbPath();
  const dbExists = existsSync(dbPath);
  const query = useMemo(() => (dbExists ? buildQuery(searchText, limit) : ""), [searchText, limit, dbExists]);
  const { data, error, isLoading, permissionView, revalidate } = useSQL<HistoryRow>(
    dbExists ? dbPath : __filename,
    query,
    {
      execute: dbExists,
      permissionPriming: "This is required to search your Aside browser history.",
      failureToastOptions: { title: "Could not search Aside history" },
    },
  );

  const entries = useMemo<HistoryEntry[]>(
    () =>
      (data ?? []).map((row) => ({
        id: `history-${row.id}`,
        url: row.url,
        title: row.title || row.url,
        lastVisitedAt: row.lastVisitedAt,
      })),
    [data],
  );

  return { data: entries, error, isAvailable: dbExists, isLoading, permissionView, revalidate };
}
