export type SessionState = 'running' | 'needs' | 'review' | 'failed' | 'merged'

export type AgentId = 'claude' | 'codex' | 'opencode' | 'gemini'

export type PermissionMode = 'plan' | 'ask' | 'edits' | 'full'

export interface LineComment {
  id: string
  file: string
  line: number
  code: string
  text: string
  status: 'draft' | 'sent' | 'addressed'
}

export interface Approval {
  kind: 'command' | 'edit'
  title: string
  reason: string
  rule: string
  command?: string
  /** Prefix that "allow for the rest of this session" would cover. */
  scope: string
  file?: FileDiff
  decision?: 'allowed' | 'denied'
  /** The person also allowed `scope` for the rest of the session. */
  always?: boolean
}

export type ItemBody =
  | { type: 'user'; text: string; comments?: LineComment[]; attached?: string[] }
  | { type: 'say'; text: string }
  | { type: 'step'; verb: 'Read' | 'Edited' | 'Created' | 'Deleted' | 'Searched' | 'Planned'; target: string; meta?: string }
  | { type: 'run'; cmd: string; status: 'running' | 'ok' | 'failed'; secs?: number; startedAt?: number; out: string[] }
  | { type: 'approval'; approval: Approval }
  | { type: 'event'; text: string }
  | { type: 'error'; title: string; detail: string; cmd: string; exit: string; out: string[] }

export type Item = ItemBody & { id: string; live?: boolean }

export interface FileDiff {
  path: string
  status: 'M' | 'A' | 'D'
  /** Unified diff body: hunk headers, context, additions, deletions. */
  patch: string
}

export interface Beat {
  after: number
  item?: ItemBody
  /** Finishes the last `run` item with this output. */
  finish?: { status: 'ok' | 'failed'; secs: number; out: string[] }
  file?: FileDiff
  /** File the agent has started but not finished. */
  writing?: string
  term?: string[]
  state?: SessionState
}

export interface PullRequest {
  number: number
  draft: boolean
  checks: 'running' | 'passed'
}

export interface Session {
  id: string
  projectId: string
  title: string
  branch: string
  path: string
  agent: AgentId
  model: string
  mode: PermissionMode
  state: SessionState
  when: string
  items: Item[]
  files: FileDiff[]
  writing?: string
  term: { title: string; lines: string[] }
  preview?: { port: number; filters: boolean }
  comments: LineComment[]
  viewed: string[]
  git: { committed: boolean; pushed: boolean; pr?: PullRequest }
  script?: Beat[]
  onAllow?: Beat[]
  onDeny?: Beat[]
  onRetry?: Beat[]
  followUp?: Beat[]
  mergedAs?: string
}

export interface Project {
  id: string
  name: string
  hostId: string
  root: string
  base: string
  issues: { key: string; title: string }[]
}

export interface Host {
  id: string
  name: string
  kind: 'local' | 'ssh'
}
