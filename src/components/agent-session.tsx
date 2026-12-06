import {
  Action,
  ActionPanel,
  Alert,
  Color,
  confirmAlert,
  Form,
  Icon,
  type Image,
  Keyboard,
  List,
  showToast,
  Toast,
  useNavigation,
} from "@raycast/api";
import { type MutatePromise, useForm, usePromise } from "@raycast/utils";
import { useEffect, useMemo, useRef } from "react";
import {
  type AgentSession,
  type AgentSessionDetail,
  type AgentSessionList,
  archiveAgentSession,
  deleteAgentSession,
  errorMessage,
  getAgentSessionDetail,
  isRunning,
  isUnread,
  sendAgentSessionFollowUp,
  sessionKey,
  stopAgentSession,
} from "../lib/agent-sessions";
import type { AsideProfile } from "../lib/profiles";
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

interface SessionMutations {
  stop: (session: AgentSession) => Promise<void>;
  archive: (session: AgentSession) => Promise<void>;
  remove: (session: AgentSession) => Promise<void>;
}

/**
 * Session changes with optimistic list updates.
 * `shown` is the list on screen, which may still be the cached copy while the live list loads.
 */
export function createSessionMutations(
  mutate: MutatePromise<AgentSessionList, undefined>,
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
  ): Promise<void> {
    const toast = await showToast({ style: Toast.Style.Animated, title: labels.progress });
    try {
      await mutate(work(), { optimisticUpdate, rollbackOnError: true });
      toast.style = Toast.Style.Success;
      toast.title = labels.success;
    } catch (error) {
      toast.style = Toast.Style.Failure;
      toast.title = labels.failure;
      toast.message = errorMessage(error);
    }
  }

  const without = (key: string) => update((sessions) => sessions.filter((candidate) => sessionKey(candidate) !== key));

  return {
    stop: (session) => {
      const key = sessionKey(session);
      return run(
        { progress: "Stopping session…", success: "Session stopped", failure: "Couldn't stop session" },
        () => stopAgentSession(session),
        update((sessions) =>
          sessions.map((candidate) =>
            sessionKey(candidate) === key ? { ...candidate, status: "interrupted" } : candidate,
          ),
        ),
      );
    },
    archive: (session) =>
      run(
        { progress: "Archiving session…", success: "Session archived", failure: "Couldn't archive session" },
        () => archiveAgentSession(session),
        without(sessionKey(session)),
      ),
    remove: async (session) => {
      const confirmed = await confirmAlert({
        title: "Delete Session?",
        message: `"${session.title}" will be permanently deleted from Aside. This cannot be undone.`,
        icon: { source: Icon.Trash, tintColor: Color.Red },
        primaryAction: { title: "Delete", style: Alert.ActionStyle.Destructive },
      });
      if (!confirmed) return;
      return run(
        { progress: "Deleting session…", success: "Session deleted", failure: "Couldn't delete session" },
        () => deleteAgentSession(session),
        without(sessionKey(session)),
      );
    },
  };
}

interface SessionActionsSectionProps {
  session: AgentSession;
  mutations: SessionMutations;
}

export function SessionActionsSection({ session, mutations }: SessionActionsSectionProps) {
  return (
    <ActionPanel.Section title="Session">
      {isRunning(session.status) && (
        <Action
          title="Stop Session"
          icon={Icon.Stop}
          shortcut={{ modifiers: ["cmd", "opt"], key: "." }}
          onAction={() => mutations.stop(session)}
        />
      )}
      <Action
        title="Archive Session"
        icon={Icon.Tray}
        shortcut={{ modifiers: ["cmd", "opt"], key: "a" }}
        onAction={() => mutations.archive(session)}
      />
      <Action
        title="Delete Session"
        icon={Icon.Trash}
        style={Action.Style.Destructive}
        shortcut={Keyboard.Shortcut.Common.Remove}
        onAction={() => mutations.remove(session)}
      />
      <Action.CopyToClipboard title="Copy Session ID" content={session.id} shortcut={Keyboard.Shortcut.Common.Copy} />
    </ActionPanel.Section>
  );
}

function FollowUpForm({ session, onSent }: { session: AgentSession; onSent: () => void }) {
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

export function useSessionInspection(session?: AgentSession) {
  const { account, id, status, updatedAt } = session ?? {};
  // A new selection or list revision gets a new request. usePromise retains the last result while loading.
  const request = useMemo(
    () => (account && id ? { account, id, status, updatedAt } : undefined),
    [account, id, status, updatedAt],
  );
  const abortable = useRef<AbortController>(undefined);
  const { data, isLoading, revalidate } = usePromise(
    async (target: typeof request) => {
      if (!target) return;
      const signal = abortable.current?.signal;
      try {
        return { request: target, result: await getAgentSessionDetail(target.account, target.id, signal) };
      } catch (error) {
        if (!signal?.aborted)
          return { request: target, result: error instanceof Error ? error : new Error(String(error)) };
      }
    },
    [request],
    { execute: Boolean(request), abortable },
  );
  const inspection = data?.request === request ? data?.result : undefined;
  const detail = inspection instanceof Error ? undefined : inspection;
  useRevalidateWhile(!isLoading && isRunning(detail?.status ?? status ?? ""), revalidate);
  return { inspection, revalidate };
}

interface SessionDetailPaneProps {
  session: AgentSession;
  profile?: AsideProfile;
  inspection?: AgentSessionDetail | Error;
}

export function SessionDetailPane({ session, profile, inspection }: SessionDetailPaneProps) {
  const detail = inspection instanceof Error ? undefined : inspection;
  const status = sessionStatus(session.status);
  const updatedAt = detail?.updatedAt ?? session.updatedAt;
  const source = sourceLabel(session.source);

  let markdown = "";
  if (inspection instanceof Error) {
    markdown = `Couldn't load this session.\n\n${inspection.message}`;
  } else if (detail) {
    const answer =
      detail.answer ??
      (isRunning(session.status) ? "_Aside is working on this session…_" : "_This session has no answer yet._");
    markdown = detail.error ? `> **Run failed:** ${detail.error}\n\n${answer}` : answer;
  }

  const Metadata = List.Item.Detail.Metadata;
  return (
    <List.Item.Detail
      isLoading={inspection === undefined}
      markdown={markdown}
      metadata={
        <Metadata>
          <Metadata.TagList title="Status">
            <Metadata.TagList.Item text={status.label} color={status.color} />
            {isUnread({ ...session, updatedAt }) && <Metadata.TagList.Item text="Unread in Aside" color={Color.Blue} />}
          </Metadata.TagList>
          {profile && <Metadata.Label title="Profile" text={profile.name} icon={getProfileAvatar(profile.directory)} />}
          <Metadata.Label title="Updated" text={formatDate(updatedAt)} />
          <Metadata.Label title="Started" text={formatDate(session.createdAt)} />
          {source && <Metadata.Label title="Started From" text={source} />}
          {detail?.model && <Metadata.Label title="Model" text={detail.model} />}
        </Metadata>
      }
    />
  );
}
