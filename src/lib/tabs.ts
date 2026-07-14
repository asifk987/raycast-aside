import { BrowserExtension, environment } from "@raycast/api";
import { listAsideTabs } from "./applescript";
import { getPinnedTabIds } from "./session";
import type { Tab } from "./types";

const FAVICON_TIMEOUT_MS = 250;

async function getBrowserExtensionTabs() {
  if (!environment.canAccess(BrowserExtension)) return [];
  return Promise.race([
    BrowserExtension.getTabs().catch(() => []),
    new Promise<[]>((resolve) => setTimeout(() => resolve([]), FAVICON_TIMEOUT_MS)),
  ]);
}

/**
 * AppleScript is the source of truth for tab identity. It sees every tab,
 * including ones Raycast's Browser Extension can't (file://, chrome://, empty
 * new-tab pages). The Browser Extension is consulted in parallel only to
 * harvest favicons (which AS doesn't expose); they're attached by URL match.
 *
 * `Tab.id` is the stable Aside AppleScript id, used as React key, optimistic-
 * state key, and the handle passed back into AS for switch/close.
 */
export async function getTabs(): Promise<Tab[]> {
  const [asTabs, beTabs, pinnedTabIds] = await Promise.all([
    listAsideTabs(),
    getBrowserExtensionTabs(),
    getPinnedTabIds(),
  ]);

  const faviconByUrl = new Map<string, string>();
  for (const t of beTabs) {
    if (t.favicon && !faviconByUrl.has(t.url)) faviconByUrl.set(t.url, t.favicon);
  }

  return asTabs.map((t) => ({
    id: t.asideId,
    url: t.url,
    title: t.title || "",
    favicon: faviconByUrl.get(t.url),
    isPinned: pinnedTabIds.has(t.asideId),
  }));
}
