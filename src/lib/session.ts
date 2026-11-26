import { promises as fs } from "fs";
import { join } from "path";
import { getPreferenceValues } from "@raycast/api";
import { ASIDE_USER_DATA_DIR } from "./constants";
import { getAsideProfiles } from "./profiles";

const HEADER_SIZE = 8;
const SET_TAB_WINDOW_COMMAND = 0;
const SET_PINNED_STATE_COMMAND = 12;

interface ProfileSessionState {
  pinnedTabIds: Set<string>;
  windowIds: Set<string>;
}

interface SessionTabState {
  pinnedTabIds: Set<string>;
  /**
   * Owning profile directory by window id. Incognito windows are never recorded, and Aside
   * writes a new window a few seconds after it opens, so some live windows have no entry.
   */
  profileByWindowId: Map<string, string>;
}

/** Chromium names each session file Session_<start timestamp> and keeps finished sessions for restore. */
async function newestSessionFile(profileDirectory: string): Promise<string | undefined> {
  const sessionsDir = join(ASIDE_USER_DATA_DIR, profileDirectory, "Sessions");
  let names: string[];
  try {
    names = (await fs.readdir(sessionsDir)).filter((name) => /^Session_\d+$/.test(name));
  } catch {
    return undefined;
  }

  const newest = names.sort((left, right) => Number(right.slice(8)) - Number(left.slice(8)))[0];
  return newest ? join(sessionsDir, newest) : undefined;
}

/** Replay SetTabWindow and SetPinnedState commands from one SNSS session file. */
function parseSessionState(sessionData: Buffer): ProfileSessionState | undefined {
  if (sessionData.length < HEADER_SIZE || sessionData.toString("ascii", 0, 4) !== "SNSS") return undefined;

  const pinnedTabIds = new Set<string>();
  const windowIds = new Set<string>();

  let offset = HEADER_SIZE;
  while (offset + 2 <= sessionData.length) {
    const commandSize = sessionData.readUInt16LE(offset);
    offset += 2;
    if (commandSize < 1 || offset + commandSize > sessionData.length) break;

    const command = sessionData[offset];
    if (command === SET_TAB_WINDOW_COMMAND && commandSize >= 9) {
      windowIds.add(sessionData.readInt32LE(offset + 1).toString());
    } else if (command === SET_PINNED_STATE_COMMAND && commandSize >= 6) {
      const tabId = sessionData.readInt32LE(offset + 1).toString();
      if (sessionData[offset + 5] !== 0) {
        pinnedTabIds.add(tabId);
      } else {
        pinnedTabIds.delete(tabId);
      }
    }
    offset += commandSize;
  }
  return { pinnedTabIds, windowIds };
}

/**
 * Pinned tabs and window owners across every profile, because the live tab snapshot spans all
 * profiles' windows. Chromium never reuses a session id, so an old session file cannot claim a live window.
 */
export async function getSessionTabState(): Promise<SessionTabState> {
  const { profile } = getPreferenceValues<Preferences>();
  const profiles = await getAsideProfiles(profile);
  const states = await Promise.all(
    profiles.map(async ({ directory }) => {
      const path = await newestSessionFile(directory);
      const data = path ? await fs.readFile(path).catch(() => undefined) : undefined;
      return { directory, state: data && parseSessionState(data) };
    }),
  );

  const pinnedTabIds = new Set<string>();
  const profileByWindowId = new Map<string, string>();
  for (const { directory, state } of states) {
    if (!state) continue;
    for (const id of state.pinnedTabIds) pinnedTabIds.add(id);
    for (const id of state.windowIds) profileByWindowId.set(id, directory);
  }
  return { pinnedTabIds, profileByWindowId };
}
