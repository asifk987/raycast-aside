import { execFile } from "child_process";
import { constants, promises as fs } from "fs";
import { homedir } from "os";
import { basename, join } from "path";

// The Aside CLI installs into ~/.aside/cli and links itself from ~/.local/bin, which Raycast's PATH omits.
const CLI_CANDIDATES = [
  join(homedir(), ".local", "bin", "aside"),
  join(homedir(), ".aside", "cli", "Aside CLI.app", "Contents", "MacOS", "aside"),
];
const CLI_TIMEOUT_MS = 20_000;
// A follow-up only has to start the run. The session keeps working inside Aside after the CLI stops waiting.
const FOLLOW_UP_WAIT = "1s";

export const ASIDE_CLI_INSTALL_COMMAND = "curl -fsSL https://releases.aside.com/install.sh | bash";

export class AsideCliMissingError extends Error {
  constructor() {
    super("The Aside CLI is not installed.");
    this.name = "AsideCliMissingError";
  }
}

interface SessionAccount {
  /** CLI account flag that owns the session, such as `u0`. */
  account: string;
  /** Owning profile directory, known when the account is bound to exactly one profile. */
  profile?: string;
}

export interface AgentSession extends SessionAccount {
  id: string;
  title: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  readAt?: string;
  /** Where the session started, such as `sidepanel`, `cli`, or `routine`. */
  source?: string;
}

export interface AgentSessionList {
  sessions: AgentSession[];
  /** Profile directories bound to the CLI's accounts. */
  profiles: string[];
  /** Accounts whose sessions could not be read. */
  failures: (SessionAccount & { message: string })[];
}

export interface AgentSessionDetail {
  status: string;
  updatedAt?: string;
  answer: string | null;
  error: string | null;
  model?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value ? value : undefined;
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function isRunning(status: string): boolean {
  return status === "running";
}

/** Aside's own read state. Opening a session in Raycast does not mark it read in Aside. */
export function isUnread(session: AgentSession): boolean {
  if (isRunning(session.status)) return false;
  return !session.readAt || Date.parse(session.readAt) < Date.parse(session.updatedAt);
}

export function sessionKey({ account, id }: AgentSession): string {
  return `${account}:${id}`;
}

async function findCli(): Promise<string> {
  const usable = await Promise.all(
    CLI_CANDIDATES.map((path) =>
      fs.access(path, constants.X_OK).then(
        () => true,
        () => false,
      ),
    ),
  );
  const index = usable.indexOf(true);
  if (index === -1) throw new AsideCliMissingError();
  return CLI_CANDIDATES[index];
}

interface RunJsonOptions {
  prompt?: string;
  signal?: AbortSignal;
}

/**
 * Run a CLI command with `--json`. A run that stops waiting exits 1 but still prints JSON,
 * so printed output wins over the exit code. A prompt goes after `--` so it can start with a dash.
 */
async function runJson(args: string[], { prompt, signal }: RunJsonOptions = {}): Promise<unknown> {
  const cli = await findCli();
  signal?.throwIfAborted();
  const argv = [...args, "--json", ...(prompt === undefined ? [] : ["--", prompt])];
  const stdout = await new Promise<string>((resolve, reject) => {
    execFile(cli, argv, { signal, timeout: CLI_TIMEOUT_MS, maxBuffer: 32 * 1024 * 1024 }, (error, out, err) => {
      if (signal?.aborted) return reject(signal.reason);
      if (out.trim()) return resolve(out);
      const firstLine = err
        .split("\n")
        .map((line) => line.trim())
        .find(Boolean);
      reject(new Error(firstLine?.replace(/^Error:\s*/, "") ?? error?.message ?? "The Aside CLI printed nothing."));
    });
  });
  return JSON.parse(stdout);
}

/** Pin session commands to the local browser so a remote CLI default host never intercepts them. */
function runSessionJson(args: string[], account: string, options?: RunJsonOptions): Promise<unknown> {
  return runJson(["session", ...args, "--account", account, "--host", "local"], options);
}

function parseAccounts(json: unknown): { accounts: SessionAccount[]; profiles: string[] } {
  if (!isRecord(json) || !Array.isArray(json.accounts))
    throw new Error("The Aside CLI returned an unreadable account list.");
  const profiles = new Set<string>();
  const accounts = json.accounts.flatMap((account) => {
    if (!isRecord(account) || typeof account.id !== "number") return [];
    const bindings = Array.isArray(account.profileBindings) ? account.profileBindings : [];
    const directories = bindings.flatMap((binding) =>
      isRecord(binding) && typeof binding.profilePath === "string" ? [basename(binding.profilePath)] : [],
    );
    for (const directory of directories) profiles.add(directory);
    return [{ account: `u${account.id}`, profile: directories.length === 1 ? directories[0] : undefined }];
  });
  return { accounts, profiles: [...profiles] };
}

function triggerSource(trigger: unknown): string | undefined {
  if (!isRecord(trigger)) return undefined;
  if (trigger.type === "standalone-routine") return "routine";
  return text(trigger.source) ?? text(trigger.type);
}

async function getAccountSessions(owner: SessionAccount): Promise<AgentSession[]> {
  const json = await runSessionJson(["list"], owner.account);
  if (!isRecord(json) || !Array.isArray(json.sessions))
    throw new Error("The Aside CLI returned an unreadable session list.");
  return json.sessions.flatMap((session) => {
    if (!isRecord(session)) return [];
    const id = text(session.id);
    const updatedAt = text(session.updatedAt);
    if (!id || !updatedAt) return [];
    return [
      {
        ...owner,
        id,
        title: text(session.title) ?? "Untitled Session",
        status: text(session.status) ?? "unknown",
        createdAt: text(session.createdAt) ?? updatedAt,
        updatedAt,
        readAt: text(session.readAt),
        source: triggerSource(session.trigger),
      },
    ];
  });
}

/** Every CLI account's sessions, newest first. One unreadable account does not hide the others. */
export async function getAgentSessions(): Promise<AgentSessionList> {
  const { accounts, profiles } = parseAccounts(await runJson(["account", "list"]));
  const results = await Promise.allSettled(accounts.map(getAccountSessions));

  const sessions: AgentSession[] = [];
  const failures: AgentSessionList["failures"] = [];
  results.forEach((result, index) => {
    if (result.status === "fulfilled") {
      sessions.push(...result.value);
    } else {
      failures.push({ ...accounts[index], message: errorMessage(result.reason) });
    }
  });
  if (failures.length > 0 && failures.length === accounts.length) throw new Error(failures[0].message);

  sessions.sort((left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt));
  return { sessions, profiles, failures };
}

/** A session's status and latest answer. The CLI exposes no full transcript. */
export async function getAgentSessionDetail(
  account: string,
  id: string,
  signal?: AbortSignal,
): Promise<AgentSessionDetail> {
  const json = await runSessionJson(["inspect", id], account, { signal });
  if (!isRecord(json) || !isRecord(json.session)) throw new Error("The Aside CLI returned an unreadable session.");
  return {
    status: text(json.session.status) ?? "unknown",
    updatedAt: text(json.session.updatedAt),
    answer: text(json.answer) ?? null,
    error: text(json.error) ?? null,
    model: isRecord(json.session.model) ? text(json.session.model.modelId) : undefined,
  };
}

/** A running session queues the message after its current step. Any other session resumes with it. */
export async function sendAgentSessionFollowUp(session: AgentSession, prompt: string): Promise<void> {
  const running = isRunning(session.status);
  const json = await runSessionJson(
    running ? ["queue", session.id] : ["resume", session.id, "--timeout", FOLLOW_UP_WAIT],
    session.account,
    { prompt },
  );
  if (isRecord(json) && json.outcome === "failed")
    throw new Error(text(json.error) ?? "Aside couldn't run the follow-up.");
}

export async function stopAgentSession(session: AgentSession): Promise<void> {
  await runSessionJson(["stop", session.id], session.account);
}

export async function archiveAgentSession(session: AgentSession): Promise<void> {
  await runSessionJson(["archive", session.id], session.account);
}

export async function deleteAgentSession(session: AgentSession): Promise<void> {
  await runSessionJson(["delete", session.id, "--yes"], session.account);
}
