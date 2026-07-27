import { Action, ActionPanel, getPreferenceValues, Icon, List, showToast, Toast } from "@raycast/api";
import { getFavicon, useFrecencySorting, usePromise } from "@raycast/utils";
import { useMemo, useState } from "react";
import {
  OpenBookmarkAction,
  OpenInDefaultBrowserAction,
  OpenInAsideAction,
  ReloadAction,
  UrlActions,
} from "./components/actions";
import { getBookmarks } from "./lib/bookmarks";
import { filterSearchable } from "./lib/search";

export default function SearchBookmarks() {
  const [searchText, setSearchText] = useState("");
  const { profile } = getPreferenceValues<Preferences.SearchBookmarks>();
  const { data, isLoading, error, revalidate } = usePromise(getBookmarks, [profile], {
    onError(err) {
      showToast({ style: Toast.Style.Failure, title: "Could not read bookmarks", message: err.message });
    },
  });

  const {
    data: sortedBookmarks,
    visitItem,
    resetRanking,
  } = useFrecencySorting(data ?? [], {
    namespace: "aside-bookmarks",
    key: (bookmark) => bookmark.id,
  });
  const bookmarksJson = useMemo(
    () =>
      JSON.stringify(
        (data ?? []).map(({ title, url, folder }) => ({
          title: title || url,
          url,
          folder: folder || null,
        })),
        null,
        2,
      ),
    [data],
  );
  const filteredBookmarks = filterSearchable(sortedBookmarks, searchText, (bookmark) => bookmark.folder);
  if (error && !isLoading) {
    return (
      <List>
        <List.EmptyView
          icon={Icon.XMarkCircle}
          title="Failed to Load Bookmarks"
          description={error.message}
          actions={
            <ActionPanel>
              <ReloadAction subject="Bookmarks" revalidate={revalidate} />
            </ActionPanel>
          }
        />
      </List>
    );
  }

  return (
    <List
      isLoading={isLoading}
      searchText={searchText}
      onSearchTextChange={setSearchText}
      searchBarPlaceholder="Search Aside bookmarks…"
      filtering={false}
    >
      {filteredBookmarks.length === 0 && !isLoading ? (
        <List.EmptyView
          icon={Icon.Bookmark}
          title="No Bookmarks Found"
          description={searchText ? "No bookmarks match your search." : "Bookmark a page in Aside to see it here."}
        />
      ) : (
        filteredBookmarks.map((bookmark) => (
          <List.Item
            key={bookmark.id}
            icon={getFavicon(bookmark.url, { fallback: Icon.Bookmark })}
            title={bookmark.title || bookmark.url}
            subtitle={bookmark.url}
            accessories={bookmark.folder ? [{ icon: Icon.Folder, text: bookmark.folder }] : undefined}
            actions={
              <ActionPanel>
                <ActionPanel.Section>
                  <OpenBookmarkAction bookmark={bookmark} onOpen={() => visitItem(bookmark)} />
                  <OpenInAsideAction
                    url={bookmark.url}
                    onOpen={() => void visitItem(bookmark).catch((error) => console.error("Bookmark ranking:", error))}
                  />
                </ActionPanel.Section>
                <UrlActions url={bookmark.url} title={bookmark.title || bookmark.url} />
                <ActionPanel.Section title="Bookmark">
                  <OpenInDefaultBrowserAction url={bookmark.url} />
                  <Action.CopyToClipboard
                    title="Copy Bookmarks as JSON"
                    icon={Icon.Clipboard}
                    shortcut={{ modifiers: ["cmd", "shift"], key: "e" }}
                    content={bookmarksJson}
                  />
                  <Action
                    title="Reset Ranking"
                    icon={Icon.ArrowCounterClockwise}
                    onAction={() => resetRanking(bookmark)}
                  />
                  <ReloadAction subject="Bookmarks" revalidate={revalidate} />
                </ActionPanel.Section>
              </ActionPanel>
            }
          />
        ))
      )}
    </List>
  );
}
