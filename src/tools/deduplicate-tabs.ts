import { Action, Tool } from "@raycast/api";
import { deduplicateTabs, getLiveTabSnapshot, planDuplicateTabs } from "../lib/tabs";

export const confirmation: Tool.Confirmation<Record<string, never>> = async () => {
  const snapshot = await getLiveTabSnapshot();
  const duplicates = planDuplicateTabs(snapshot.tabs);
  if (duplicates.length === 0) {
    return {
      style: Action.Style.Destructive,
      message: "No duplicate Aside tabs are open right now. Check again and close any that appear?",
      info: [{ name: "Preserved", value: "Pinned tabs, then the first open tab for each exact URL" }],
    };
  }
  const sample = duplicates
    .slice(0, 3)
    .map((tab) => tab.title || tab.url || tab.id)
    .join("; ");
  return {
    style: Action.Style.Destructive,
    message: `Close ${duplicates.length} duplicate Aside tab${duplicates.length === 1 ? "" : "s"}?`,
    info: [
      { name: "Duplicates", value: String(duplicates.length) },
      { name: "Sample", value: sample },
      { name: "Preserved", value: "Pinned tabs, then the first open tab for each exact URL" },
      { name: "Note", value: "Tabs are re-checked when you confirm" },
    ],
  };
};

/** Close duplicate Aside tabs while preserving the first tab for each exact URL. */
export default async function tool() {
  return deduplicateTabs();
}
