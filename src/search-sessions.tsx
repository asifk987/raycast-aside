import { Action, ActionPanel, Color, getPreferenceValues, Icon, List } from "@raycast/api";
import { showFailureToast, useCachedPromise, useCachedState, usePromise } from "@raycast/utils";
import { type ReactElement, useState } from "react";
import { RefreshAction } from "./components/actions";
import {
  createSessionMutations,
  FollowUpAction,
  SessionActionsSection,
  SessionDetailPane,
  sessionStatus,
  sourceLabel,
  useRevalidateWhile,
  useSessionInspection,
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

function sessionItemId({ account, id }: AgentSession): string {
  return `${account}:${id}`;
}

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
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [isShowingDetail, setIsShowingDetail] = useCachedState("agent-sessions-show-detail", false);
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
  const mutations = createSessionMutations(mutate, data);

  // A failed refresh hides cached sessions so the error view shows instead of a stale list.
  const sessions = error ? [] : data.sessions;

  const profiles = allProfiles.filter((profile) => data.profiles.includes(profile.directory));
  const profileByDirectory = new Map(profiles.map((profile) => [profile.directory, profile]));
  const { profileFilter, showProfileNames, accessory } = useAllProfilesFilter(profiles);
  const visibleSessions = profileFilter
    ? sessions.filter((session) => session.profile === profileFilter.directory)
    : sessions;
  const failures = error ? [] : data.failures;
  const selectedSession = isShowingDetail
    ? visibleSessions.find((session) => sessionItemId(session) === selectedItemId)
    : undefined;
  const { inspection, revalidate: revalidateInspection } = useSessionInspection(selectedSession);
  const selectedDetail = inspection instanceof Error ? undefined : inspection;
  useRevalidateWhile(
    sessions.some((session) => isRunning(session.status)) || isRunning(selectedDetail?.status ?? ""),
    revalidate,
  );

  const refreshAll = () => Promise.all([revalidate(), selectedSession ? revalidateInspection() : undefined]);
  const onFollowUpSent = () => void refreshAll();
  const refresh = async () => {
    const [list, detail] = await refreshAll();
    if (list instanceof Error) throw list;
    if (detail?.result instanceof Error) throw detail.result;
  };
  const toggleDetailAction = (
    <Action
      title={isShowingDetail ? "Hide Details" : "Show Details"}
      icon={isShowingDetail ? Icon.AppWindowList : Icon.AppWindowSidebarRight}
      shortcut={{ modifiers: ["cmd", "shift"], key: "d" }}
      onAction={() => setIsShowingDetail((showing) => !showing)}
    />
  );

  function renderSession(session: AgentSession) {
    const id = sessionItemId(session);
    const profile = session.profile ? profileByDirectory.get(session.profile) : undefined;
    const status = sessionStatus(session.status);
    const selected = session === selectedSession;
    const detail = selected ? selectedDetail : undefined;
    const current = detail ? { ...session, status: detail.status } : session;

    return (
      <List.Item
        key={id}
        id={id}
        icon={{ value: status.icon, tooltip: status.label }}
        title={session.title}
        keywords={[status.label, profile?.name, sourceLabel(session.source)].filter(
          (value): value is string => !!value,
        )}
        accessories={
          isShowingDetail ? undefined : getSessionAccessories(session, status, showProfileNames ? profile : undefined)
        }
        detail={selected && <SessionDetailPane session={current} profile={profile} inspection={inspection} />}
        actions={
          <ActionPanel>
            <ActionPanel.Section>
              {toggleDetailAction}
              <FollowUpAction session={current} onSent={onFollowUpSent} />
              {detail?.answer && (
                <Action.CopyToClipboard title="Copy Answer" content={detail.answer} icon={Icon.Clipboard} />
              )}
            </ActionPanel.Section>
            <SessionActionsSection session={current} mutations={mutations} />
            <ActionPanel.Section>
              <RefreshAction subject={selected ? "Session" : "Sessions"} revalidate={refresh} />
            </ActionPanel.Section>
          </ActionPanel>
        }
      />
    );
  }

  return (
    <List
      isLoading={isLoading || isLoadingProfiles}
      isShowingDetail={isShowingDetail}
      onSelectionChange={setSelectedItemId}
      searchText={searchText}
      onSearchTextChange={setSearchText}
      filtering={{ keepSectionOrder: true }}
      searchBarPlaceholder="Search agent sessions…"
      searchBarAccessory={accessory}
    >
      {!isLoading && (
        <SessionsEmptyView
          error={error}
          searchText={searchText}
          profile={profileFilter}
          revalidate={refresh}
          hideDetailAction={isShowingDetail ? toggleDetailAction : undefined}
        />
      )}

      {failures.length > 0 && (
        <List.Section title="Unavailable">
          {failures.map((failure) => {
            const name = (failure.profile && profileByDirectory.get(failure.profile)?.name) ?? failure.account;
            return (
              <List.Item
                key={failure.account}
                id={`unavailable:${failure.account}`}
                icon={{ source: Icon.Warning, tintColor: Color.Orange }}
                title={`${name} Sessions Unavailable`}
                subtitle={isShowingDetail ? undefined : failure.message}
                detail={isShowingDetail && <List.Item.Detail markdown={failure.message} />}
                actions={
                  <ActionPanel>
                    <RefreshAction subject="Sessions" revalidate={refresh} />
                    {isShowingDetail && toggleDetailAction}
                  </ActionPanel>
                }
              />
            );
          })}
        </List.Section>
      )}

      {groupSessions(visibleSessions).map(([title, group]) => (
        <List.Section key={title} title={title} subtitle={`${group.length}`}>
          {group.map(renderSession)}
        </List.Section>
      ))}
    </List>
  );
}

function getSessionAccessories(
  session: AgentSession,
  status: ReturnType<typeof sessionStatus>,
  profile?: AsideProfile,
): List.Item.Accessory[] {
  const updatedAt = new Date(session.updatedAt);
  const accessories: List.Item.Accessory[] = [];
  if (isUnread(session)) {
    accessories.push({
      icon: { source: Icon.CircleFilled, tintColor: Color.Blue },
      tooltip: "Not yet opened in Aside",
    });
  }
  if (status.showTag) accessories.push({ tag: { value: status.label, color: status.color } });
  if (profile) {
    accessories.push({
      icon: getProfileAvatar(profile.directory),
      text: profile.name,
      tooltip: `Profile: ${profile.name}`,
    });
  }
  accessories.push({ date: updatedAt, tooltip: `Updated ${updatedAt.toLocaleString()}` });

  return accessories;
}

interface SessionsEmptyViewProps {
  error?: Error;
  searchText: string;
  profile?: AsideProfile;
  revalidate: () => Promise<unknown>;
  hideDetailAction?: ReactElement;
}

function SessionsEmptyView({ error, searchText, profile, revalidate, hideDetailAction }: SessionsEmptyViewProps) {
  const missingCli = error instanceof AsideCliMissingError;
  const scope = profile ? ` in ${profile.name}` : "";
  const searching = Boolean(searchText.trim());
  const message = missingCli
    ? {
        icon: Icon.Terminal,
        title: "Aside CLI Required",
        description:
          "Agent sessions are read through the Aside CLI. Install it and sign in with `aside login`, then refresh.",
      }
    : error
      ? { icon: Icon.Warning, title: "Agent Sessions Unavailable", description: error.message }
      : {
          icon: Icon.Bubble,
          title: searching ? `No Matching Sessions${scope}` : `No Agent Sessions${scope}`,
          description: searching ? undefined : "Tasks you give Aside's agent appear here.",
        };

  return (
    <List.EmptyView
      {...message}
      actions={
        <ActionPanel>
          {missingCli && <Action.CopyToClipboard title="Copy Install Command" content={ASIDE_CLI_INSTALL_COMMAND} />}
          <RefreshAction subject="Sessions" revalidate={revalidate} />
          {hideDetailAction}
        </ActionPanel>
      }
    />
  );
}
