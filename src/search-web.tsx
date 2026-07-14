import { Action, ActionPanel, Icon, type LaunchProps, List } from "@raycast/api";
import { getFavicon, usePromise } from "@raycast/utils";
import { useRef, useState } from "react";
import { OpenInDefaultBrowserAction, ReloadAction, UrlActions } from "./components/actions";
import { HistoryListItem } from "./components/history-list-item";
import { TabListItem } from "./components/tab-list-item";
import { ASIDE_BUNDLE_ID, SEARCH } from "./lib/constants";
import { useHistorySearch } from "./lib/history";
import { filterSearchable } from "./lib/search";
import { useSuggestions } from "./lib/suggestions";
import { getTabs } from "./lib/tabs";
import type { Suggestion } from "./lib/types";
import { extractDomain } from "./lib/url";

export default function SearchWeb(props: LaunchProps) {
  const [searchText, setSearchText] = useState(props.fallbackText ?? "");

  const { data: tabs, isLoading: isLoadingTabs, error: tabsError, mutate, revalidate } = usePromise(getTabs);

  const pendingCloseIdsRef = useRef<Set<string>>(new Set());

  const {
    data: history,
    error: historyError,
    isLoading: isLoadingHistory,
    permissionView,
    revalidate: revalidateHistory,
  } = useHistorySearch(searchText, 25);
  const { data: suggestions, isLoading: isLoadingSuggestions } = useSuggestions(searchText);

  if (permissionView) return permissionView;

  const tabsVisible = (tabs ?? []).filter((t) => !pendingCloseIdsRef.current.has(t.id));
  const filteredTabs = filterSearchable(tabsVisible, searchText);
  const pinnedTabs = filteredTabs.filter((tab) => tab.isPinned);
  const activeTabs = filteredTabs.filter((tab) => !tab.isPinned);

  const allSuggestions = suggestions ?? [];
  const urlSuggestions = allSuggestions.filter((s) => s.type === "url");
  const searchSuggestions = allSuggestions.filter((s) => s.type === "search");

  const isLoading = isLoadingTabs || isLoadingHistory || isLoadingSuggestions;
  const isHistoryReady = !isLoadingTabs && !isLoadingHistory;

  return (
    <List
      isLoading={isLoading}
      searchText={searchText}
      onSearchTextChange={setSearchText}
      searchBarPlaceholder="Search your Aside tabs and browser history…"
      filtering={false}
      throttle
    >
      {urlSuggestions.length > 0 && (
        <List.Section title="Open URL">
          {urlSuggestions.map((suggestion) => (
            <SuggestionListItem key={suggestion.id} suggestion={suggestion} />
          ))}
        </List.Section>
      )}

      {searchSuggestions.length > 0 && (
        <List.Section
          title="Search Suggestions"
          subtitle={`${searchSuggestions.length} suggestion${searchSuggestions.length === 1 ? "" : "s"}`}
        >
          {searchSuggestions.map((suggestion) => (
            <SuggestionListItem key={suggestion.id} suggestion={suggestion} />
          ))}
        </List.Section>
      )}

      {pinnedTabs.length > 0 && (
        <List.Section title="Pinned Tabs" subtitle={`${pinnedTabs.length}`}>
          {pinnedTabs.map((tab) => (
            <TabListItem
              key={tab.id}
              tab={tab}
              tabs={tabs}
              mutate={mutate}
              revalidate={revalidate}
              pendingCloseIdsRef={pendingCloseIdsRef}
            />
          ))}
        </List.Section>
      )}

      {!isLoadingTabs && tabsError && (
        <List.Section title="Active Tabs">
          <List.Item
            icon={Icon.Warning}
            title="Active Tabs Unavailable"
            subtitle={tabsError.message}
            actions={
              <ActionPanel>
                <ReloadAction subject="Tabs" revalidate={revalidate} />
              </ActionPanel>
            }
          />
        </List.Section>
      )}

      {activeTabs.length > 0 && (
        <List.Section title="Active Tabs" subtitle={`${activeTabs.length}`}>
          {activeTabs.map((tab) => (
            <TabListItem
              key={tab.id}
              tab={tab}
              tabs={tabs}
              mutate={mutate}
              revalidate={revalidate}
              pendingCloseIdsRef={pendingCloseIdsRef}
            />
          ))}
        </List.Section>
      )}

      {isHistoryReady && historyError && (
        <List.Section title="History">
          <List.Item
            icon={Icon.Warning}
            title="History Unavailable"
            subtitle={historyError.message}
            actions={
              <ActionPanel>
                <ReloadAction subject="History" revalidate={revalidateHistory} />
              </ActionPanel>
            }
          />
        </List.Section>
      )}

      {isHistoryReady && !historyError && history.length > 0 && (
        <List.Section title="History" subtitle={`${history.length}`}>
          {history.map((entry) => (
            <HistoryListItem key={entry.id} entry={entry} revalidate={revalidateHistory} />
          ))}
        </List.Section>
      )}

      {!isLoading && searchText.length === 0 && (
        <List.EmptyView
          icon={Icon.MagnifyingGlass}
          title="Search the Web"
          description={`Type a query and hit ↩︎ to search ${SEARCH.name}.`}
        />
      )}
    </List>
  );
}

function SuggestionListItem({ suggestion }: { suggestion: Suggestion }) {
  const isUrl = suggestion.type === "url";
  return (
    <List.Item
      icon={isUrl ? getFavicon(suggestion.url, { fallback: Icon.Globe }) : Icon.MagnifyingGlass}
      title={suggestion.query}
      subtitle={isUrl ? extractDomain(suggestion.url) : undefined}
      keywords={[suggestion.url]}
      actions={
        <ActionPanel>
          <ActionPanel.Section>
            <Action.Open
              title={isUrl ? "Open URL in Aside" : `Search ${SEARCH.name}`}
              target={suggestion.url}
              application={ASIDE_BUNDLE_ID}
              icon={isUrl ? Icon.Globe : Icon.MagnifyingGlass}
            />
            <OpenInDefaultBrowserAction url={suggestion.url} />
          </ActionPanel.Section>
          <UrlActions url={suggestion.url} title={suggestion.query} />
        </ActionPanel>
      }
    />
  );
}
