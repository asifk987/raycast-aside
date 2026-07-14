import { open } from "@raycast/api";
import { runAppleScript } from "@raycast/utils";
import { APPLESCRIPT_TIMEOUT_MS, ASIDE_BUNDLE_ID } from "./constants";
import { normalizeURL } from "./url";

// AppleScript is the only reliable way to enumerate, switch, and close Aside
// tabs by a stable handle. Aside's scripting dictionary exposes `tab > id` as a
// unique-per-session string we can round-trip back into AS to act on the exact
// tab. URL-based matching breaks on duplicates.

function escape(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

export interface AsideTabRef {
  asideId: string;
  url: string;
  title: string;
}

type AsideTabActionResult = "success" | "not_found" | "not_running" | "failed";

/**
 * Enumerate every open tab as `asideId<US>url<US>title`, separated by record
 * separators. Control characters avoid collisions with page metadata.
 */
export async function listAsideTabs(): Promise<AsideTabRef[]> {
  const script = `
    set fieldSep to character id 31
    set recordSep to character id 30
    tell application "Aside"
      if not running then return ""
      set output to {}
      repeat with w in windows
        repeat with t in tabs of w
          try
            set tId to id of t as text
            set tUrl to URL of t as text
            set tTitle to title of t as text
            set end of output to tId & fieldSep & tUrl & fieldSep & tTitle
          end try
        end repeat
      end repeat
      set AppleScript's text item delimiters to recordSep
      set s to output as text
      set AppleScript's text item delimiters to ""
      return s
    end tell
  `;

  const raw = await runAppleScript(script, { timeout: APPLESCRIPT_TIMEOUT_MS });
  if (!raw || raw.trim() === "") return [];
  return raw
    .split("\x1E")
    .map((line) => line.split("\x1F"))
    .filter((parts) => parts.length >= 2)
    .map(([asideId, url, title = ""]) => ({ asideId, url, title }));
}

/**
 * Focus a tab by its Aside id. Set the owning window's active tab index and
 * bring it forward because Aside does not expose a tab selection command.
 */
export async function switchToAsideTabById(asideId: string): Promise<AsideTabActionResult> {
  const id = escape(asideId);
  const script = `
    tell application "Aside"
      if not running then return "not_running"
      set foundTab to false
      repeat with w in windows
        set tabIndex to 0
        repeat with t in tabs of w
          set tabIndex to tabIndex + 1
          try
            if (id of t as text) is "${id}" then
              set active tab index of w to tabIndex
              set index of w to 1
              activate
              set foundTab to true
              exit repeat
            end if
          end try
        end repeat
        if foundTab then exit repeat
      end repeat
      if foundTab then return "success" else return "not_found"
    end tell
  `;
  try {
    const result = await runAppleScript(script, { timeout: APPLESCRIPT_TIMEOUT_MS });
    const status = result.trim();
    return status === "success" || status === "not_found" || status === "not_running" ? status : "failed";
  } catch (error) {
    console.error("switchToAsideTabById:", error);
    return "failed";
  }
}

/**
 * Close a tab by its Aside id.
 */
export async function closeAsideTabById(asideId: string): Promise<AsideTabActionResult> {
  const id = escape(asideId);
  const script = `
    tell application "Aside"
      if not running then return "not_running"
      set foundTab to false
      repeat with w in windows
        repeat with t in tabs of w
          try
            if (id of t as text) is "${id}" then
              close t
              set foundTab to true
              exit repeat
            end if
          end try
        end repeat
        if foundTab then exit repeat
      end repeat
      if foundTab then return "success" else return "not_found"
    end tell
  `;
  try {
    const result = await runAppleScript(script, { timeout: APPLESCRIPT_TIMEOUT_MS });
    const status = result.trim();
    return status === "success" || status === "not_found" || status === "not_running" ? status : "failed";
  } catch (error) {
    console.error("closeAsideTabById:", error);
    return "failed";
  }
}

export async function closeAsideTabsById(asideIds: string[]): Promise<string[]> {
  if (asideIds.length === 0) return [];

  const idList = asideIds.map((id) => `"${escape(id)}"`).join(", ");
  const script = `
    set idsToClose to {${idList}}
    set closedIds to {}
    set sep to character id 31
    tell application "Aside"
      if not running then return ""
      repeat with w in windows
        repeat with tabIndex from (count tabs of w) to 1 by -1
          try
            set t to tab tabIndex of w
            set tId to id of t as text
            if idsToClose contains tId then
              close t
              set end of closedIds to tId
            end if
          end try
        end repeat
      end repeat
    end tell
    set AppleScript's text item delimiters to sep
    set output to closedIds as text
    set AppleScript's text item delimiters to ""
    return output
  `;

  try {
    const raw = await runAppleScript(script, { timeout: APPLESCRIPT_TIMEOUT_MS });
    const closedIds = new Set(raw ? raw.split("\x1F") : []);
    return asideIds.filter((id) => !closedIds.has(id));
  } catch (error) {
    console.error("closeAsideTabsById:", error);
    return asideIds;
  }
}

/**
 * Open a URL as a new tab in the frontmost Aside window. Cold-start delegates
 * to the OS URL handler to avoid racing Aside's own default window.
 */
export async function openUrlInAside(url: string): Promise<void> {
  const normalizedUrl = normalizeURL(url);
  const script = `
    on run argv
    set targetUrl to item 1 of argv
    if application "Aside" is not running then return "not_running"
    tell application "Aside"
      activate
      if (count of windows) is 0 then make new window
      tell window 1
        make new tab with properties {URL:targetUrl}
      end tell
    end tell
    return "opened"
    end run
  `;
  const result = await runAppleScript(script, [normalizedUrl], { timeout: APPLESCRIPT_TIMEOUT_MS });
  if (result.trim() === "not_running") await open(normalizedUrl, ASIDE_BUNDLE_ID);
}

export async function createNewTab(): Promise<void> {
  const script = `
    tell application "Aside"
      activate
      if (count of windows) is 0 then
        make new window
      else
        tell window 1 to make new tab
      end if
    end tell
  `;
  await runAppleScript(script, { timeout: APPLESCRIPT_TIMEOUT_MS });
}

export async function createNewWindow(): Promise<void> {
  const script = `
    tell application "Aside"
      make new window
      activate
    end tell
    return true
  `;
  await runAppleScript(script, { timeout: APPLESCRIPT_TIMEOUT_MS });
}

export async function createNewIncognitoWindow(): Promise<void> {
  const script = `
    tell application "Aside"
      make new window with properties {mode:"incognito"}
      activate
    end tell
  `;
  await runAppleScript(script, { timeout: APPLESCRIPT_TIMEOUT_MS });
}
