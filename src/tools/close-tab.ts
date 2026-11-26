import { closeAsideTabById } from "../lib/applescript";
import { requireNonEmpty } from "../lib/tool-input";

type Input = {
  /** Current session-scoped Aside tab ID from `get-tabs` or `get-active-tab`. Use the exact ID and never infer it. */
  tabId: string;
};

/** Close an exact live Aside tab using an ID returned by `get-tabs` or `get-active-tab`. */
export default async function tool(input: Input) {
  const tabId = requireNonEmpty(input.tabId, "Tab ID");
  return { tabId, status: await closeAsideTabById(tabId) };
}
