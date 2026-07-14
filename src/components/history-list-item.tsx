import { ActionPanel, Icon, List } from "@raycast/api";
import { getFavicon } from "@raycast/utils";
import type { HistoryEntry } from "../lib/types";
import { extractDomain } from "../lib/url";
import { OpenInAsideAction, OpenInDefaultBrowserAction, ReloadAction, UrlActions } from "./actions";

interface HistoryListItemProps {
  entry: HistoryEntry;
  revalidate?: () => Promise<unknown> | void;
}

export function HistoryListItem({ entry, revalidate }: HistoryListItemProps) {
  return (
    <List.Item
      id={entry.id}
      icon={getFavicon(entry.url, { fallback: Icon.Clock })}
      title={entry.title}
      subtitle={extractDomain(entry.url)}
      keywords={[entry.url, entry.title]}
      accessories={[{ text: new Date(entry.lastVisitedAt).toLocaleDateString() }]}
      actions={
        <ActionPanel>
          <ActionPanel.Section>
            <OpenInAsideAction url={entry.url} />
            <OpenInDefaultBrowserAction url={entry.url} />
          </ActionPanel.Section>
          <UrlActions url={entry.url} title={entry.title} />
          {revalidate && (
            <ActionPanel.Section>
              <ReloadAction subject="History" revalidate={revalidate} />
            </ActionPanel.Section>
          )}
        </ActionPanel>
      }
    />
  );
}
