import { Action, ActionPanel, Color, getPreferenceValues, Icon, List } from "@raycast/api";
import { showFailureToast, useCachedPromise, useCachedState, usePromise } from "@raycast/utils";
import { useState } from "react";
import { RefreshAction } from "./components/actions";
import {
  AgentSessionDetail,
  createSessionMutations,
  FollowUpAction,
  type SessionMutations,
  SessionActionsSection,
  sessionStatus,
  sourceLabel,
  useRevalidateWhile,
} from "./components/agent-session";
import { getProfileAvatar, useAllProfilesFilter } from "./components/profile-dropdown";
import {
  type AgentSession,
  type AgentSessionList,
  AsideCliMissingError,
  ASIDE_CLI_INSTALL_COMMAND,
  getAgentSessions,
  isRunning,
  isUnread,
} from "./lib/agent-sessions";
import { type AsideProfile, getAsideProfiles } from "./lib/profiles";

const DAY_MS = 86_400_000;
const EMPTY_LIST: AgentSessionList = { sessions: [], profiles: [], failures: [] };

function dateSection(updatedAt: string, startOfToday: number): string {
  const time = Date.parse(updatedAt);
  if (time >= startOfToday) return "Today";
  if (time >= startOfToday - DAY_MS) return "Yesterday";
  if (time >= startOfToday - 6 * DAY_MS) return "Previous 7 Days";
  if (time >= startOfToday - 29 * DAY_MS) return "Previous 30 Days";
  return "Older";
}

/** Running sessions first, then finished ones by how recently they changed. Input is newest first. */
function groupSessions(sessions: AgentSession[]): [string, AgentSession[]][] {
  const startOfToday = new Date().setHours(0, 0, 0, 0);
  const groups = new Map<string, AgentSession[]>([["Running", []]]);
  for (const session of sessions) {
    const title = isRunning(session.status) ? "Running" : dateSection(session.updatedAt, startOfToday);
    const group = groups.get(title);
    if (group) {
      group.push(session);
    } else {
      groups.set(title, [session]);
    }
  }
  return [...groups].filter(([, group]) => group.length > 0);
}

export default function SearchAgentSessions() {
  const [searchText, setSearchText] = useState("");
  const { profile: configuredProfile } = getPreferenceValues<Preferences.SearchSessions>();
  const { data: allProfiles, isLoading: isLoadingProfiles } = useCachedPromise(getAsideProfiles, [configuredProfile], {
    initialData: [] as AsideProfile[],
  });
  // The command opens with the last known sessions, then refreshes through the CLI.
  const [cachedList, setCachedList] = useCachedState("agent-sessions", EMPTY_LIST);
  const {
    data: liveList,
    isLoading,
    error,
    mutate,
    revalidate,
  } = usePromise(getAgentSessions, [], {
    onData: setCachedList,
    onError: (loadError) => {
      if (!(loadError instanceof AsideCliMissingError)) {
        void showFailureToast(loadError, { title: "Couldn't load agent sessions" });
      }
    },
  });
  const data = liveList ?? cachedList;
  const mutations = createSessionMutations(mutate, revalidate, data);

  // A failed refresh hides cached sessions so the error view shows instead of a stale list.
  const sessions = error ? [] : data.sessions;
  useRevalidateWhile(
    sessions.some((session) => isRunning(session.status)),
    revalidate,
  );

  const profiles = allProfiles.filter((profile) => data.profiles.includes(profile.directory));
  const profileByDirectory = new Map(profiles.map((profile) => [profile.directory, profile]));
  const { profileFilter, showProfileNames, accessory } = useAllProfilesFilter(profiles);
  const visibleSessions = profileFilter
    ? sessions.filter((session) => session.profile === profileFilter.directory)
    : sessions;
  const failures = error ? [] : data.failures;

  return (
    <List
      isLoading={isLoading || isLoadingProfiles}
      searchText={searchText}
      onSearchTextChange={setSearchText}
      filtering={{ keepSectionOrder: true }}
      searchBarPlaceholder="Search agent sessions…"
      searchBarAccessory={accessory}
    >
      {!isLoading && (
        <SessionsEmptyView error={error} searchText={searchText} profile={profileFilter} revalidate={revalidate} />
      )}

      {failures.length > 0 && (
        <List.Section title="Unavailable">
          {failures.map((failure) => {
            const name = (failure.profile && profileByDirectory.get(failure.profile)?.name) ?? failure.account;
            return (
              <List.Item
                key={failure.account}
                icon={{ source: Icon.Warning, tintColor: Color.Orange }}
                title={`${name} Sessions Unavailable`}
                subtitle={failure.message}
                actions={
                  <ActionPanel>
                    <RefreshAction subject="Sessions" revalidate={revalidate} />
                  </ActionPanel>
                }
              />
            );
          })}
        </List.Section>
      )}

      {groupSessions(visibleSessions).map(([title, group]) => (
        <List.Section key={title} title={title} subtitle={`${group.length}`}>
          {group.map((session) => (
            <SessionListItem
              key={`${session.account}:${session.id}`}
              session={session}
              profile={session.profile ? profileByDirectory.get(session.profile) : undefined}
              showProfile={showProfileNames}
              mutations={mutations}
            />
          ))}
        </List.Section>
      ))}
    </List>
  );
}

interface SessionListItemProps {
  session: AgentSession;
  profile?: AsideProfile;
  showProfile: boolean;
  mutations: SessionMutations;
}

function SessionListItem({ session, profile, showProfile, mutations }: SessionListItemProps) {
  const status = sessionStatus(session.status);
  const updatedAt = new Date(session.updatedAt);
  const accessories: List.Item.Accessory[] = [];
  if (isUnread(session)) {
    accessories.push({
      icon: { source: Icon.CircleFilled, tintColor: Color.Blue },
      tooltip: "Not yet opened in Aside",
    });
  }
  if (status.showTag) accessories.push({ tag: { value: status.label, color: status.color } });
  if (showProfile && profile) {
    accessories.push({
      icon: getProfileAvatar(profile.directory),
      text: profile.name,
      tooltip: `Profile: ${profile.name}`,
    });
  }
  accessories.push({ date: updatedAt, tooltip: `Updated ${updatedAt.toLocaleString()}` });

  return (
    <List.Item
      id={`${session.account}:${session.id}`}
      icon={{ value: status.icon, tooltip: status.label }}
      title={session.title}
      keywords={[status.label, profile?.name, sourceLabel(session.source)].filter((value): value is string => !!value)}
      accessories={accessories}
      actions={
        <ActionPanel>
          <ActionPanel.Section>
            <Action.Push
              title="Show Session"
              icon={Icon.Sidebar}
              target={<AgentSessionDetail session={session} profile={profile} mutations={mutations} />}
            />
            <FollowUpAction session={session} onSent={() => void mutations.refresh()} />
          </ActionPanel.Section>
          <SessionActionsSection session={session} mutations={mutations} />
          <ActionPanel.Section>
            <RefreshAction subject="Sessions" revalidate={mutations.refresh} />
          </ActionPanel.Section>
        </ActionPanel>
      }
    />
  );
}

interface SessionsEmptyViewProps {
  error?: Error;
  searchText: string;
  profile?: AsideProfile;
  revalidate: () => Promise<unknown>;
}

function SessionsEmptyView({ error, searchText, profile, revalidate }: SessionsEmptyViewProps) {
  const refresh = <RefreshAction subject="Sessions" revalidate={revalidate} />;

  if (error instanceof AsideCliMissingError) {
    return (
      <List.EmptyView
        icon={Icon.Terminal}
        title="Aside CLI Required"
        description="Agent sessions are read through the Aside CLI. Install it and sign in with `aside login`, then refresh."
        actions={
          <ActionPanel>
            <Action.CopyToClipboard title="Copy Install Command" content={ASIDE_CLI_INSTALL_COMMAND} />
            {refresh}
          </ActionPanel>
        }
      />
    );
  }
  if (error) {
    return (
      <List.EmptyView
        icon={Icon.Warning}
        title="Agent Sessions Unavailable"
        description={error.message}
        actions={<ActionPanel>{refresh}</ActionPanel>}
      />
    );
  }

  const scope = profile ? ` in ${profile.name}` : "";
  return (
    <List.EmptyView
      icon={Icon.Bubble}
      title={searchText.trim() ? `No Matching Sessions${scope}` : `No Agent Sessions${scope}`}
      description={searchText.trim() ? undefined : "Tasks you give Aside's agent appear here."}
      actions={<ActionPanel>{refresh}</ActionPanel>}
    />
  );
}
