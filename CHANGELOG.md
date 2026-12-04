# Aside Changelog

## [Search Tabs and Agent Sessions] - {PR_MERGE_DATE}

- Added a Search Tabs command for finding and acting on open tabs, with a profile filter that starts on All Profiles.
- Added Search Agent Sessions with a toggleable side pane that shows the selected session's latest answer and details. Send follow-ups, stop, archive, or delete sessions through the Aside CLI.
- Fixed tab commands reaching a different Chromium browser instead of Aside on some Macs.
- Upgraded to Raycast API 2.15.1 for Raycast v2.
- Fixed Search Aside crashing when the search text looks like a host followed by a colon and a path.
- Kept redirect hops hidden in history after their destination is visited again, and filter history before collapsing redirects.
- Deduplicate Tabs checks all profiles, keeps pinned tabs, skips blank tabs, and handles normal and incognito windows separately.
- Tab actions now report a real failure instead of "not found", and find the tab with one read per window.
- Pinned state is read from the newest session file of every profile.
- History errors now include the underlying cause.
- Hardened the live tab snapshot against separator characters in page titles.
- Raycast AI now retries a cut-off tab search at the maximum limit before asking you to narrow it.
- Raycast AI can close a single, explicitly requested tab without another prompt. Deduplicating tabs through Raycast AI still requires confirmation.

## [Search Improvements] - 2026-08-30

- Added profile-aware bookmark results to Search Aside, with shared ranking and a five-item preview before typing.
- Collapsed Chromium redirect chains to their final destinations without hiding independent visits that share a title or timestamp.
- Made live tab loading significantly faster by fetching Aside tab details in bulk.
- Added total match counts to Search Aside's 25-item history preview.
- Renamed the non-pinned tab section from "Other Tabs" to "Open Tabs" for clarity.
- Added stable-color duotone avatars to profile switchers.

## [Initial Version] - 2026-08-19

- Added search, focus, duplicate, close, and deduplication workflows for open Aside tabs.
- Added bookmark search with nested folders, frecency ranking, and profile selection.
- Added unified Google search, URL opening, open tabs, and browsing history.
- Added a dedicated command for searching Aside browser history with profile selection.
- Added commands for opening a new tab, window, and incognito window in Aside.
- Added Raycast AI tools for bounded browser-state reads and exact tab actions, with destructive confirmations and eval coverage.
