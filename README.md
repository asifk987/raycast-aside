# Aside

Search and control open tabs, bookmarks, and browser history in Aside.

Aside is a focused Raycast companion for [Aside](https://aside.com/). It lets you find and focus open tabs, search bookmarks and browsing history, run web searches, and open new browser windows without leaving Raycast.

## Features

| Command | Description |
|:---|:---|
| Search Aside | Search Google, open URLs, find bookmarks and history, and jump to open tabs. |
| Search Tabs | Search open tabs across all profiles or one profile, then focus, duplicate, or close them. |
| Search Agent Sessions | Read, follow up on, stop, archive, or delete Aside agent sessions. Requires the Aside CLI. |
| Search Bookmarks | Search Aside bookmarks, open saved pages, and manage bookmark ranking. |
| Search Browser History | Search recently visited pages from the configured Aside profile. |
| Open New Tab | Open a new tab in the frontmost Aside window. |
| Open New Window | Open a new Aside window. |
| Open New Incognito Window | Open a new Aside incognito window. |

**Capabilities include:**
* Focus, reload, close, duplicate, or deduplicate tabs (keeps pinned tabs and the first tab per URL)
* Search nested bookmarks with shared frecency ranking from Search Aside or the dedicated command
* Auto-discover Aside profiles and switch bookmarks/history from the search-bar dropdown; Search Tabs filters open tabs by profile and starts on All Profiles
* Copy URLs, titles, Markdown links, and bookmark exports; create Raycast Quicklinks from results

## AI Extension

Mention `@aside` in Raycast AI to inspect live tab metadata, search the configured history and bookmarks, or control exact tabs and windows. AI Extension availability and usage limits depend on Raycast's current plan or beta access. The AI instructions require a fresh tab lookup before passing a session-scoped ID to an action, so duplicate URLs remain distinguishable.

Example prompts:

- `@aside find my Raycast docs tab`
- `@aside focus the GitHub repo tab`
- `@aside close duplicate tabs`
- `@aside search my history for MCP docs`
- `@aside open raycast.com in a new tab`

## How It Works

Open tabs are read through Aside's AppleScript dictionary using stable per-session tab IDs. Those IDs let focus, duplicate, and close actions target the exact selected tab, even when multiple tabs share a URL. Duplicate creates the new tab in the selected tab's current window, including incognito windows. A tab's profile comes from the windows recorded in each profile's session file, so incognito windows and windows opened a few seconds ago appear under All Profiles only.

Bookmarks are read from Aside's Chromium-format `Bookmarks` file. History is queried read-only from Aside's Chromium `History` database. Google suggestions are requested only while using the Search Aside command.

Search Agent Sessions reads your Aside agent sessions through the Aside CLI (`aside`) for every signed-in CLI account. Press Return or ⌘⇧D to show or hide the selected session's latest answer and metadata alongside the list. Follow-ups keep running inside Aside after Raycast closes. Opening session details in Raycast does not mark the session read in Aside.

## Requirements

- Raycast and Aside installed on macOS
- Aside launched at least once so its profile data exists
- The Aside CLI, installed and signed in, for Search Agent Sessions only
- Raycast AI available and enabled for AI Extension use

## Contributing

**Via Raycast (recommended):**

1. Use the "Fork Extension" action in Raycast's root search
2. Run `npm install && npm run dev` from the extension folder

When submitting changes, add yourself to contributors in `package.json` and update `CHANGELOG.md`.
