import { ActionPanel, getPreferenceValues, Icon, type LaunchProps, List } from "@raycast/api";
import { useCachedPromise, useCachedState, usePromise } from "@raycast/utils";
import { useRef, useState } from "react";
import { RefreshAction } from "./components/actions";
import { useAllProfilesFilter } from "./components/profile-dropdown";
import { TabSection } from "./components/tab-list-item";
import { type AsideProfile, getAsideProfiles } from "./lib/profiles";
import { filterSearchable } from "./lib/search";
import { getTabs } from "./lib/tabs";
import type { Tab } from "./lib/types";

export default function SearchTabs(props: LaunchProps) {
  const [searchText, setSearchText] = useState(props.fallbackText ?? "");
  const { profile: configuredProfile } = getPreferenceValues<Preferences.SearchTabs>();
  // Cached so the command opens with the last known tabs and profile dropdown, then refreshes from Aside.
  const { data: profiles, isLoading: isLoadingProfiles } = useCachedPromise(getAsideProfiles, [configuredProfile], {
    initialData: [] as AsideProfile[],
  });
  const [cachedTabs, setCachedTabs] = useCachedState<Tab[]>("tabs", []);
  const {
    data: liveTabs,
    isLoading: isLoadingTabs,
    error,
    mutate,
    revalidate,
  } = usePromise(getTabs, [], { onData: setCachedTabs });
  const pendingCloseIdsRef = useRef<Set<string>>(new Set());

  const { profileFilter, showProfileNames, accessory } = useAllProfilesFilter(profiles);
  // A failed refresh hides the cached tabs so the error view shows instead of a stale list.
  const visibleTabs = (error ? [] : (liveTabs ?? cachedTabs)).filter(
    (tab) => !pendingCloseIdsRef.current.has(tab.id) && (!profileFilter || tab.profile === profileFilter.directory),
  );
  const filteredTabs = filterSearchable(visibleTabs, searchText);
  const sectionProps = {
    mutate,
    revalidate,
    pendingCloseIdsRef,
    profiles: showProfileNames ? profiles : undefined,
  };

  const isLoading = isLoadingTabs || isLoadingProfiles;
  const emptyTitle = searchText.trim() ? "No Matching Tabs" : "No Open Tabs";

  return (
    <List
      isLoading={isLoading}
      searchText={searchText}
      onSearchTextChange={setSearchText}
      searchBarPlaceholder="Search open tabs by title or URL…"
      searchBarAccessory={accessory}
      filtering={false}
    >
      {!isLoading && (
        <List.EmptyView
          icon={error ? Icon.Warning : Icon.AppWindowList}
          title={
            error ? "Open Tabs Unavailable" : profileFilter ? `${emptyTitle} in ${profileFilter.name}` : emptyTitle
          }
          description={error?.message}
          actions={
            <ActionPanel>
              <RefreshAction subject="Tab List" revalidate={revalidate} />
            </ActionPanel>
          }
        />
      )}
      <TabSection title="Pinned Tabs" tabs={filteredTabs.filter((tab) => tab.isPinned)} {...sectionProps} />
      <TabSection title="Open Tabs" tabs={filteredTabs.filter((tab) => !tab.isPinned)} {...sectionProps} />
    </List>
  );
}
