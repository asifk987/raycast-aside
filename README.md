# Aside

Search and control the Aside browser directly from Raycast.

Aside is a focused Raycast companion for [Aside](https://aside.com/). It lets you find and switch between open tabs, search bookmarks and browsing history, run Google searches, and open new browser windows without leaving Raycast.

## Features

- Search open Aside tabs by title or URL
- Switch to or close the exact selected tab, including duplicate URLs
- Deduplicate open tabs while preserving the first tab for each URL
- Search bookmarks across nested folders with frecency ranking
- Search recent Aside history alongside open tabs and Google suggestions
- Search the full Aside history corpus from a dedicated command
- Open URLs and searches directly in Aside
- Copy URLs, titles, Markdown links, and bookmark exports
- Create Raycast Quicklinks from tabs, bookmarks, history, and search results
- Open a new tab, window, or incognito window

## Commands

| Command                   | Description                                                                                 |
| ------------------------- | ------------------------------------------------------------------------------------------- |
| Search Aside              | Search Google, open URLs, revisit history, and jump to pinned or active tabs from one view. |
| Search Bookmarks          | Search Aside bookmarks, open saved pages, and manage bookmark ranking.                      |
| Search Browser History    | Search recently visited pages from the configured Aside profile.                            |
| Open New Tab              | Open a new tab in the frontmost Aside window.                                               |
| Open New Window           | Open a new Aside window.                                                                    |
| Open New Incognito Window | Open a new Aside incognito window.                                                          |

## AI Extension

With Raycast v2 and Raycast AI available and enabled, mention `@aside` in Raycast AI to inspect live tab metadata, search the configured history and bookmarks, or control exact tabs and windows. AI Extension availability and usage limits depend on Raycast's current plan or beta access. The AI instructions require a fresh tab lookup before passing a session-scoped ID to an action, so duplicate URLs remain distinguishable.

Example prompts:

- `@aside find my Raycast docs tab`
- `@aside switch to the GitHub repo tab`
- `@aside close duplicate tabs`
- `@aside search my history for MCP docs`
- `@aside open raycast.com in a new tab`

## Requirements

- Raycast for macOS
- Raycast v2 with Raycast AI available and enabled for AI Extension use. Availability and usage limits depend on Raycast's current plan or beta access. Normal commands keep their existing requirements.
- Aside installed on macOS
- Aside launched at least once so its profile data exists
- macOS Automation permission for Raycast to control Aside
- Full Disk Access for Raycast if macOS requests it while reading Aside profile data

The Raycast browser extension is optional. When available, it supplies favicons for tab results. Aside remains the source of truth for which tabs are open and for tab actions.

## Setup

1. Install and open [Aside](https://aside.com/).
2. Run any Aside command from Raycast.
3. Approve the macOS Automation prompt when Raycast first controls Aside.
4. Grant Raycast Full Disk Access if macOS requests it while reading history or bookmarks.
5. Leave **Aside Profile** set to `Default` unless you use another Chromium profile folder inside `~/Library/Application Support/Aside`.

## How It Works

Open tabs are read through Aside's AppleScript dictionary using stable per-session tab IDs. Those IDs let switch and close actions target the exact selected tab, even when multiple tabs share a URL.

Bookmarks are read from Aside's Chromium-format `Bookmarks` file. History is queried read-only from Aside's Chromium `History` database. Google suggestions are requested only while using the Search Aside command.

## Privacy

Normal commands read tabs, bookmarks, and history locally from the selected Aside profile. Search text entered in Search Aside is sent to Google's suggestion and search services when those results are requested.

When you invoke `@aside`, the inputs and filtered, bounded tool results needed to answer the request can become part of the Raycast AI conversation. Raycast handles that data under its [AI Privacy and Security](https://manual.raycast.com/ai/raycast-ai-privacy-security) policies. The extension does not independently send the entire browser dataset to an extension-owned server.

The extension does not put history, suggestion queries, or bookmark datasets into Raycast Cache or LocalStorage. Bookmark ranking is its only extension-managed persistent state.

## Notes

This is an unofficial Raycast extension for Aside and is not affiliated with or endorsed by Aside. Aside is a trademark of its respective owner.
