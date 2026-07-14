import { promises as fs } from "fs";
import { join } from "path";
import { getPreferenceValues } from "@raycast/api";
import { ASIDE_USER_DATA_DIR } from "./constants";

const HEADER_SIZE = 8;
const SET_PINNED_STATE_COMMAND = 12;

/** Read Chromium's session command log and return the current pinned state by tab id. */
export async function getPinnedTabIds(): Promise<Set<string>> {
  const { profile } = getPreferenceValues<Preferences>();
  const sessionsDir = join(ASIDE_USER_DATA_DIR, profile || "Default", "Sessions");

  let sessionFiles: string[];
  try {
    sessionFiles = (await fs.readdir(sessionsDir)).filter((name) => name.startsWith("Session_"));
  } catch {
    return new Set();
  }

  const files = (
    await Promise.all(
      sessionFiles.map(async (name) => {
        const path = join(sessionsDir, name);
        try {
          return { path, modifiedAt: (await fs.stat(path)).mtimeMs };
        } catch {
          return undefined;
        }
      }),
    )
  ).filter((file): file is { path: string; modifiedAt: number } => Boolean(file));
  files.sort((a, b) => a.modifiedAt - b.modifiedAt);

  const pinnedById = new Map<string, boolean>();
  for (const file of files) {
    let data: Buffer;
    try {
      data = await fs.readFile(file.path);
    } catch {
      continue;
    }
    if (data.length < HEADER_SIZE || data.toString("ascii", 0, 4) !== "SNSS") continue;

    let offset = HEADER_SIZE;
    while (offset + 2 <= data.length) {
      const commandSize = data.readUInt16LE(offset);
      offset += 2;
      if (commandSize < 1 || offset + commandSize > data.length) break;

      if (data[offset] === SET_PINNED_STATE_COMMAND && commandSize >= 6) {
        const tabId = data.readInt32LE(offset + 1).toString();
        pinnedById.set(tabId, data[offset + 5] !== 0);
      }
      offset += commandSize;
    }
  }

  return new Set([...pinnedById].filter(([, pinned]) => pinned).map(([id]) => id));
}
