import { Icon, List } from "@raycast/api";
import { useState } from "react";
import type { AsideProfile } from "../lib/profiles";

const PROFILE_AVATARS = [
  "profile-avatar-blue.svg",
  "profile-avatar-purple.svg",
  "profile-avatar-green.svg",
  "profile-avatar-orange.svg",
  "profile-avatar-magenta.svg",
  "profile-avatar-yellow.svg",
];

/** Dropdown value for every profile. A slash can never be a profile directory name. */
const ALL_PROFILES = "/";

export function getProfileAvatar(directory: string): string {
  if (directory === "Default") return PROFILE_AVATARS[0];

  const profileNumber = /^Profile (\d+)$/.exec(directory)?.[1];
  if (profileNumber) return PROFILE_AVATARS[Number(profileNumber) % PROFILE_AVATARS.length];

  let hash = 0;
  for (const character of directory) {
    hash = (hash * 31 + (character.codePointAt(0) ?? 0)) >>> 0;
  }
  return PROFILE_AVATARS[hash % PROFILE_AVATARS.length];
}

interface ProfileDropdownProps {
  profiles: AsideProfile[];
  value: string;
  onChange: (profile: string) => void;
  /** Offer an All Profiles item whose value is `ALL_PROFILES`. */
  includeAll?: boolean;
}

export function ProfileDropdown({ profiles, value, onChange, includeAll }: ProfileDropdownProps) {
  const items = profiles.map((profile) => (
    <List.Dropdown.Item
      key={profile.directory}
      value={profile.directory}
      title={profile.name}
      icon={getProfileAvatar(profile.directory)}
      keywords={[profile.directory]}
    />
  ));

  return (
    <List.Dropdown tooltip="Aside Profile" value={value} onChange={onChange}>
      {includeAll ? (
        <>
          <List.Dropdown.Section>
            <List.Dropdown.Item value={ALL_PROFILES} title="All Profiles" icon={Icon.AppWindowGrid2x2} />
          </List.Dropdown.Section>
          <List.Dropdown.Section>{items}</List.Dropdown.Section>
        </>
      ) : (
        items
      )}
    </List.Dropdown>
  );
}

export function useAllProfilesFilter(profiles: AsideProfile[]) {
  const [selectedDirectory, setSelectedDirectory] = useState(ALL_PROFILES);
  const canFilter = profiles.length > 1;
  const profileFilter = canFilter ? profiles.find((profile) => profile.directory === selectedDirectory) : undefined;

  return {
    profileFilter,
    showProfileNames: canFilter && !profileFilter,
    accessory: canFilter ? (
      <ProfileDropdown
        includeAll
        profiles={profiles}
        value={profileFilter?.directory ?? ALL_PROFILES}
        onChange={setSelectedDirectory}
      />
    ) : undefined,
  };
}
