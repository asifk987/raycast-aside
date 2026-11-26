/// <reference types="@raycast/api">

/* 🚧 🚧 🚧
 * This file is auto-generated from the extension's manifest.
 * Do not modify manually. Instead, update the `package.json` file.
 * 🚧 🚧 🚧 */

/* eslint-disable @typescript-eslint/ban-types */

type ExtensionPreferences = {
  /** Aside Profile - Default profile for bookmarks and history. Switch profiles from command dropdowns. */
  "profile": string
}

/** Preferences accessible in all the extension's commands */
declare type Preferences = ExtensionPreferences

declare namespace Preferences {
  /** Preferences accessible in the `search-web` command */
  export type SearchWeb = ExtensionPreferences & {}
  /** Preferences accessible in the `search-tabs` command */
  export type SearchTabs = ExtensionPreferences & {}
  /** Preferences accessible in the `search-sessions` command */
  export type SearchSessions = ExtensionPreferences & {}
  /** Preferences accessible in the `search-bookmarks` command */
  export type SearchBookmarks = ExtensionPreferences & {}
  /** Preferences accessible in the `search-history` command */
  export type SearchHistory = ExtensionPreferences & {}
  /** Preferences accessible in the `open-new-tab` command */
  export type OpenNewTab = ExtensionPreferences & {}
  /** Preferences accessible in the `open-new-window` command */
  export type OpenNewWindow = ExtensionPreferences & {}
  /** Preferences accessible in the `open-new-incognito-window` command */
  export type OpenNewIncognitoWindow = ExtensionPreferences & {}
}

declare namespace Arguments {
  /** Arguments passed to the `search-web` command */
  export type SearchWeb = {}
  /** Arguments passed to the `search-tabs` command */
  export type SearchTabs = {}
  /** Arguments passed to the `search-sessions` command */
  export type SearchSessions = {}
  /** Arguments passed to the `search-bookmarks` command */
  export type SearchBookmarks = {}
  /** Arguments passed to the `search-history` command */
  export type SearchHistory = {}
  /** Arguments passed to the `open-new-tab` command */
  export type OpenNewTab = {}
  /** Arguments passed to the `open-new-window` command */
  export type OpenNewWindow = {}
  /** Arguments passed to the `open-new-incognito-window` command */
  export type OpenNewIncognitoWindow = {}
}

