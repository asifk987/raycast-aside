import {
  Action,
  ActionPanel,
  Alert,
  Color,
  confirmAlert,
  Detail,
  Form,
  Icon,
  type Image,
  Keyboard,
  showToast,
  Toast,
  useNavigation,
} from "@raycast/api";
import { type MutatePromise, useForm, usePromise } from "@raycast/utils";
import { useEffect } from "react";
import {
  type AgentSession,
  type AgentSessionList,
  archiveAgentSession,
  deleteAgentSession,
  errorMessage,
  getAgentSessionDetail,
  isRunning,
  sameSession,
  sendAgentSessionFollowUp,
  stopAgentSession,
} from "../lib/agent-sessions";
import type { AsideProfile } from "../lib/profiles";
import { RefreshAction } from "./actions";
import { getProfileAvatar } from "./profile-dropdown";

const POLL_INTERVAL_MS = 4000;

const SOURCE_LABELS: Record<string, string> = {
  sidepanel: "Side Panel",
  "tasks-page": "Tasks Page",
  "new-tab": "New Tab",
  cli: "Aside CLI",
  branch: "Branch",
  remix: "Remix",
  routine: "Routine",
};

interface StatusPresentation {
  label: string;
  icon: Image.ImageLike;
  color?: Color;
  /** Whether a list row repeats the status as a tag. Idle is the quiet default and Running has its own section. */
  showTag: boolean;
}

export function sessionStatus(status: string): StatusPresentation {
  switch (status) {
    case "running":
      return {
        label: "Running",
        icon: { source: Icon.CircleProgress50, tintColor: Color.Blue },
        color: Color.Blue,
        showTag: false,
      };
    case "idle":
      return { label: "Idle", icon: Icon.Bubble, showTag: false };
    case "interrupted":
      return {
        label: "Stopped",
        icon: { source: Icon.Stop, tintColor: Color.Orange },
        color: Color.Orange,
        showTag: true,
      };
    case "errored":
      return {
        label: "Failed",
        icon: { source: Icon.XMarkCircle, tintColor: Color.Red },
        color: Color.Red,
        showTag: true,
      };
    default: {
      const label = status.charAt(0).toUpperCase() + status.slice(1);
      return { label, icon: { source: Icon.QuestionMarkCircle, tintColor: Color.SecondaryText }, showTag: true };
    }
  }
}

export function sourceLabel(source?: string): string | undefined {
  return source ? (SOURCE_LABELS[source] ?? source) : undefined;
}

function formatDate(value: string): string {
  return new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export function useRevalidateWhile(active: boolean, revalidate: () => Promise<unknown>) {
  useEffect(() => {
    if (!active) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;

    function schedule() {
      if (stopped) return;
      timer = setTimeout(() => {
        void revalidate().then(schedule, schedule);
      }, POLL_INTERVAL_MS);
    }

    schedule();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [active, revalidate]);
}

export interface SessionMutations {
  refresh: () => Promise<unknown>;
  stop: (session: AgentSession) => Promise<boolean>;
  archive: (session: AgentSession) => Promise<boolean>;
  remove: (session: AgentSession) => Promise<boolean>;
}

/**
 * Session changes with optimistic list updates. Each resolves to whether the change succeeded.
 * `shown` is the list on screen, which may still be the cached copy while the live list loads.
 */
export function createSessionMutations(
  mutate: MutatePromise<AgentSessionList, undefined>,
  refresh: () => Promise<unknown>,
  shown: AgentSessionList,
): SessionMutations {
  const update =
    (change: (sessions: AgentSession[]) => AgentSession[]) =>
    (data: AgentSessionList | undefined): AgentSessionList => {
      const base = data ?? shown;
      return { ...base, sessions: change(base.sessions) };
    };

  async function run(
    labels: { progress: string; success: string; failure: string },
    work: () => Promise<void>,
    optimisticUpdate: (data: AgentSessionList | undefined) => AgentSessionList,
  ): Promise<boolean> {
    const toast = await showToast({ style: Toast.Style.Animated, title: labels.progress });
    try {
      await mutate(work(), { optimisticUpdate, rollbackOnError: true });
      toast.style = Toast.Style.Success;
      toast.title = labels.success;
      return true;
    } catch (error) {
      toast.style = Toast.Style.Failure;
      toast.title = labels.failure;
      toast.message = errorMessage(error);
      return false;
    }
  }

  const without = (session: AgentSession) =>
    update((sessions) => sessions.filter((candidate) => !sameSession(candidate, session)));

  return {
    refresh,
    stop: (session) =>
      run(
        { progress: "Stopping session…", success: "Session stopped", failure: "Couldn't stop session" },
        () => stopAgentSession(session),
        update((sessions) =>
          sessions.map((candidate) =>
            sameSession(candidate, session) ? { ...candidate, status: "interrupted" } : candidate,
          ),
        ),
      ),
    archive: (session) =>
      run(
        { progress: "Archiving session…", success: "Session archived", failure: "Couldn't archive session" },
        () => archiveAgentSession(session),
        without(session),
      ),
    remove: async (session) => {
      const confirmed = await confirmAlert({
        title: "Delete Session?",
        message: `"${session.title}" will be permanently deleted from Aside. This cannot be undone.`,
        icon: { source: Icon.Trash, tintColor: Color.Red },
        primaryAction: { title: "Delete", style: Alert.ActionStyle.Destructive },
      });
      if (!confirmed) return false;
      return run(
        { progress: "Deleting session…", success: "Session deleted", failure: "Couldn't delete session" },
        () => deleteAgentSession(session),
        without(session),
      );
    },
  };
}

interface SessionActionsSectionProps {
  session: AgentSession;
  mutations: SessionMutations;
  onStopped?: () => void;
  onRemoved?: () => void;
}

export function SessionActionsSection({ session, mutations, onStopped, onRemoved }: SessionActionsSectionProps) {
  return (
    <ActionPanel.Section title="Session">
      {isRunning(session.status) && (
        <Action
          title="Stop Session"
          icon={Icon.Stop}
          shortcut={{ modifiers: ["cmd", "opt"], key: "." }}
          onAction={async () => {
            if (await mutations.stop(session)) onStopped?.();
          }}
        />
      )}
      <Action
        title="Archive Session"
        icon={Icon.Tray}
        shortcut={{ modifiers: ["cmd", "opt"], key: "a" }}
        onAction={async () => {
          if (await mutations.archive(session)) onRemoved?.();
        }}
      />
      <Action
        title="Delete Session"
        icon={Icon.Trash}
        style={Action.Style.Destructive}
        shortcut={Keyboard.Shortcut.Common.Remove}
        onAction={async () => {
          if (await mutations.remove(session)) onRemoved?.();
        }}
      />
      <Action.CopyToClipboard title="Copy Session ID" content={session.id} shortcut={Keyboard.Shortcut.Common.Copy} />
    </ActionPanel.Section>
  );
}

export function FollowUpForm({ session, onSent }: { session: AgentSession; onSent: () => void }) {
  const { pop } = useNavigation();
  const running = isRunning(session.status);
  const { handleSubmit, itemProps } = useForm<{ message: string }>({
    validation: { message: (value) => (value?.trim() ? undefined : "Enter a message for Aside") },
    async onSubmit({ message }) {
      const toast = await showToast({ style: Toast.Style.Animated, title: "Sending follow-up…" });
      try {
        await sendAgentSessionFollowUp(session, message.trim());
        toast.style = Toast.Style.Success;
        toast.title = running ? "Follow-up queued" : "Follow-up sent";
        toast.message = "Aside is working on it";
        onSent();
        pop();
      } catch (error) {
        toast.style = Toast.Style.Failure;
        toast.title = "Couldn't send follow-up";
        toast.message = errorMessage(error);
      }
    },
  });

  return (
    <Form
      navigationTitle="Send Follow-Up"
      actions={
        <ActionPanel>
          <Action.SubmitForm
            title={running ? "Queue Follow-Up" : "Send Follow-Up"}
            icon={Icon.Reply}
            onSubmit={handleSubmit}
          />
        </ActionPanel>
      }
    >
      <Form.Description title="Session" text={session.title} />
      <Form.TextArea title="Message" placeholder="What should Aside do next?" {...itemProps.message} />
      <Form.Description
        text={
          running
            ? "Aside is still working. It runs this message after its current step."
            : "Aside continues this session in the background. Check back here for the answer."
        }
      />
    </Form>
  );
}

export function FollowUpAction({ session, onSent }: { session: AgentSession; onSent: () => void }) {
  return (
    <Action.Push title="Send Follow-Up" icon={Icon.Reply} target={<FollowUpForm session={session} onSent={onSent} />} />
  );
}

interface AgentSessionDetailProps {
  session: AgentSession;
  profile?: AsideProfile;
  mutations: SessionMutations;
}

export function AgentSessionDetail({ session, profile, mutations }: AgentSessionDetailProps) {
  const { pop } = useNavigation();
  const {
    data: detail,
    isLoading,
    error,
    revalidate,
  } = usePromise(getAgentSessionDetail, [session.account, session.id]);
  const current = { ...session, status: detail?.status ?? session.status };
  const status = sessionStatus(current.status);
  const updatedAt = detail?.updatedAt ?? session.updatedAt;
  const source = sourceLabel(session.source);
  useRevalidateWhile(isRunning(current.status), revalidate);

  const markdown = error
    ? `Couldn't load this session.\n\n${error.message}`
    : !detail
      ? ""
      : [
          detail.error && `> **Run failed:** ${detail.error}`,
          detail.answer ??
            (isRunning(current.status) ? "_Aside is working on this session…_" : "_This session has no answer yet._"),
        ]
          .filter(Boolean)
          .join("\n\n");

  const refreshAll = () => Promise.all([revalidate(), mutations.refresh()]);

  return (
    <Detail
      isLoading={isLoading}
      navigationTitle={session.title}
      markdown={markdown}
      metadata={
        <Detail.Metadata>
          <Detail.Metadata.TagList title="Status">
            <Detail.Metadata.TagList.Item text={status.label} color={status.color} />
          </Detail.Metadata.TagList>
          {profile && (
            <Detail.Metadata.Label title="Profile" text={profile.name} icon={getProfileAvatar(profile.directory)} />
          )}
          <Detail.Metadata.Label title="Updated" text={formatDate(updatedAt)} />
          <Detail.Metadata.Label title="Started" text={formatDate(session.createdAt)} />
          {source && <Detail.Metadata.Label title="Started From" text={source} />}
          {detail?.model && <Detail.Metadata.Label title="Model" text={detail.model} />}
        </Detail.Metadata>
      }
      actions={
        <ActionPanel>
          <ActionPanel.Section>
            <FollowUpAction session={current} onSent={() => void refreshAll()} />
            {detail?.answer && (
              <Action.CopyToClipboard title="Copy Answer" content={detail.answer} icon={Icon.Clipboard} />
            )}
          </ActionPanel.Section>
          <SessionActionsSection session={current} mutations={mutations} onStopped={revalidate} onRemoved={pop} />
          <ActionPanel.Section>
            <RefreshAction subject="Session" revalidate={refreshAll} />
          </ActionPanel.Section>
        </ActionPanel>
      }
    />
  );
}
