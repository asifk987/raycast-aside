import { promises as fs } from "fs";
import { join } from "path";
import { getPreferenceValues } from "@raycast/api";
import { ASIDE_USER_DATA_DIR } from "./constants";
import { getAsideProfiles } from "./profiles";

const HEADER_SIZE = 8;
const SET_PINNED_STATE_COMMAND = 12;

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

/** Replay SetPinnedState commands from one SNSS session file. */
function parsePinnedTabIds(sessionData: Buffer): Set<string> {
  const pinnedTabIds = new Set<string>();
  if (sessionData.length < HEADER_SIZE || sessionData.toString("ascii", 0, 4) !== "SNSS") return pinnedTabIds;

  let offset = HEADER_SIZE;
  while (offset + 2 <= sessionData.length) {
    const commandSize = sessionData.readUInt16LE(offset);
    offset += 2;
    if (commandSize < 1 || offset + commandSize > sessionData.length) break;

    if (sessionData[offset] === SET_PINNED_STATE_COMMAND && commandSize >= 6) {
      const tabId = sessionData.readInt32LE(offset + 1).toString();
      if (sessionData[offset + 5] !== 0) {
        pinnedTabIds.add(tabId);
      } else {
        pinnedTabIds.delete(tabId);
      }
    }
    offset += commandSize;
  }
  return pinnedTabIds;
}

async function getProfilePinnedTabIds(profileDirectory: string): Promise<Set<string>> {
  const path = await newestSessionFile(profileDirectory);
  if (!path) return new Set();
  try {
    return parsePinnedTabIds(await fs.readFile(path));
  } catch {
    return new Set();
  }
}

/** Pinned tab ids across every profile, because the live tab snapshot spans all profiles' windows. */
export async function getPinnedTabIds(): Promise<Set<string>> {
  const { profile } = getPreferenceValues<Preferences>();
  const profiles = await getAsideProfiles(profile);
  const pinnedTabIds = new Set<string>();
  for (const ids of await Promise.all(profiles.map((candidate) => getProfilePinnedTabIds(candidate.directory)))) {
    for (const id of ids) pinnedTabIds.add(id);
  }
  return pinnedTabIds;
}
