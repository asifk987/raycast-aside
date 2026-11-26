import { ActionPanel, Icon, List } from "@raycast/api";
import { getFavicon, type MutatePromise } from "@raycast/utils";
import type React from "react";
import type { AsideProfile } from "../lib/profiles";
import type { Tab } from "../lib/types";
import {
  CloseTabAction,
  DuplicateTabAction,
  FocusTabAction,
  ManagedDeduplicateTabsAction,
  RefreshAction,
  UrlActions,
} from "./actions";
import { getProfileAvatar } from "./profile-dropdown";

interface TabListItemProps {
  tab: Tab;
  mutate: MutatePromise<Tab[], undefined>;
  revalidate: () => Promise<unknown>;
  pendingCloseIdsRef: React.MutableRefObject<Set<string>>;
  /** When set, each row shows the profile that owns its tab. */
  profiles?: AsideProfile[];
}

type TabSectionProps = Omit<TabListItemProps, "tab"> & { title: string; tabs: Tab[] };

export function TabSection({ title, tabs, ...itemProps }: TabSectionProps) {
  if (tabs.length === 0) return null;
  return (
    <List.Section title={title} subtitle={`${tabs.length}`}>
      {tabs.map((tab) => (
        <TabListItem key={tab.id} tab={tab} {...itemProps} />
      ))}
    </List.Section>
  );
}

export function TabListItem({ tab, mutate, revalidate, pendingCloseIdsRef, profiles }: TabListItemProps) {
  const title = tab.title || tab.url;
  const profile = profiles?.find((candidate) => candidate.directory === tab.profile);

  return (
    <List.Item
      icon={tab.favicon ?? getFavicon(tab.url, { fallback: Icon.Globe })}
      title={title}
      subtitle={tab.url}
      accessories={
        profile
          ? [{ icon: getProfileAvatar(profile.directory), text: profile.name, tooltip: `Profile: ${profile.name}` }]
          : undefined
      }
      actions={
        <ActionPanel>
          <ActionPanel.Section>
            <FocusTabAction tab={tab} />
            <DuplicateTabAction tab={tab} />
          </ActionPanel.Section>
          <UrlActions url={tab.url} title={title} />
          <ActionPanel.Section title="Tab">
            <CloseTabAction tab={tab} mutate={mutate} pendingCloseIdsRef={pendingCloseIdsRef} />
            <ManagedDeduplicateTabsAction
              mutate={mutate}
              revalidate={revalidate}
              pendingCloseIdsRef={pendingCloseIdsRef}
            />
            <RefreshAction subject="Tab List" revalidate={revalidate} />
          </ActionPanel.Section>
        </ActionPanel>
      }
    />
  );
}
