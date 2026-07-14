import { ActionPanel, Icon, List } from "@raycast/api";
import { getFavicon, type MutatePromise } from "@raycast/utils";
import type React from "react";
import type { Tab } from "../lib/types";
import {
  CloseTabAction,
  ManagedDeduplicateTabsAction,
  OpenInAsideAction,
  ReloadAction,
  SwitchToTabAction,
  UrlActions,
} from "./actions";

interface TabListItemProps {
  tab: Tab;
  tabs?: Tab[];
  mutate: MutatePromise<Tab[], undefined>;
  revalidate: () => Promise<unknown> | void;
  pendingCloseIdsRef: React.MutableRefObject<Set<string>>;
}

export function TabListItem({ tab, tabs, mutate, revalidate, pendingCloseIdsRef }: TabListItemProps) {
  const title = tab.title || tab.url;

  return (
    <List.Item
      icon={tab.favicon ?? getFavicon(tab.url, { fallback: Icon.Globe })}
      title={title}
      subtitle={tab.url}
      keywords={[tab.url]}
      actions={
        <ActionPanel>
          <ActionPanel.Section>
            <SwitchToTabAction tab={tab} />
            <OpenInAsideAction url={tab.url} />
          </ActionPanel.Section>
          <UrlActions url={tab.url} title={title} />
          <ActionPanel.Section title="Tab">
            <CloseTabAction tab={tab} mutate={mutate} pendingCloseIdsRef={pendingCloseIdsRef} />
            <ManagedDeduplicateTabsAction
              tabs={tabs}
              mutate={mutate}
              revalidate={revalidate}
              pendingCloseIdsRef={pendingCloseIdsRef}
            />
            <ReloadAction subject="Tabs" revalidate={revalidate} />
          </ActionPanel.Section>
        </ActionPanel>
      }
    />
  );
}
