import { promises as fs } from "fs";
import { join } from "path";
import { ASIDE_USER_DATA_DIR } from "./constants";
import type { Bookmark } from "./types";

// Chromium bookmarks JSON shape. We model only the fields we read; everything
// else is left untyped. The file lives at
// `~/Library/Application Support/Aside/<profile>/Bookmarks`.
interface ChromiumBookmarkNode {
  type: "url" | "folder";
  id: string;
  guid?: string;
  name: string;
  url?: string;
  children?: ChromiumBookmarkNode[];
}

interface ChromiumBookmarksFile {
  roots: Record<string, ChromiumBookmarkNode>;
}

const ROOT_LABELS: Record<string, string> = {
  bookmark_bar: "Bookmarks Bar",
  other: "Other Bookmarks",
  synced: "Mobile Bookmarks",
};

function flattenTree(node: ChromiumBookmarkNode, folderPath: string[], out: Bookmark[]): void {
  if (node.type === "url" && node.url) {
    out.push({
      id: node.guid || node.id,
      title: node.name || node.url,
      url: node.url,
      folder: folderPath.length > 0 ? folderPath.join("/") : undefined,
    });
    return;
  }
  if (node.type === "folder" && Array.isArray(node.children)) {
    const nextPath = node.name ? [...folderPath, node.name] : folderPath;
    for (const child of node.children) flattenTree(child, nextPath, out);
  }
}

export async function getBookmarks(profile: string): Promise<Bookmark[]> {
  const filePath = join(ASIDE_USER_DATA_DIR, profile || "Default", "Bookmarks");

  const raw = await fs.readFile(filePath, "utf8");
  const parsed = JSON.parse(raw) as ChromiumBookmarksFile;

  const bookmarks: Bookmark[] = [];
  for (const [rootKey, rootNode] of Object.entries(parsed.roots ?? {})) {
    if (!rootNode || typeof rootNode !== "object") continue;
    const label = ROOT_LABELS[rootKey] ?? rootNode.name ?? rootKey;
    flattenTree({ ...rootNode, name: label }, [], bookmarks);
  }

  const seen = new Set<string>();
  return bookmarks.filter((b) => {
    const key = `${b.url}|${b.folder ?? ""}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
