import { Check, GitBranch, GitCommitHorizontal, GitPullRequest, Moon, PanelLeft, Sun, Trash2, Upload } from 'lucide-react'
import { Popover } from 'radix-ui'
import { useState } from 'react'
import { AGENTS, hostById, projectById } from '../data/catalog'
import type { Session } from '../data/types'
import { count } from '../diff'
import { useStore } from '../store'
import { Button, CopyText, Counts, IconButton, mod, STATE_LABEL, StateMark } from './ui'

export function TopBar({ session: s }: { session?: Session }) {
  const project = projectById(useStore((state) => state.projectId))
  const theme = useStore((state) => state.theme)
  const railOpen = useStore((state) => state.railOpen)
  const { setTheme, setRail } = useStore.getState()
  const host = hostById(project.hostId)

  return (
    <header className="topbar">
      {!railOpen && (
        <IconButton label={`Show task list (${mod} B)`} onClick={() => setRail(true)}>
          <PanelLeft size={16} />
        </IconButton>
      )}
      <span className="crumb-project">{project.name}</span>
      {s ? (
        <>
          <CopyText value={s.branch} label="branch name" className="crumb-branch">
            <GitBranch size={13} />
            {s.branch}
          </CopyText>
          <CopyText value={s.path} label="worktree path" className="crumb-path">
            {host.kind === 'ssh' ? `${host.name}:${s.path}` : s.path}
          </CopyText>
          <span className="state-chip" data-state={s.state} role="status">
            <StateMark state={s.state} />
            {STATE_LABEL[s.state]}
          </span>
        </>
      ) : (
        <span className="dim">New task</span>
      )}
      <span className="spring" />
      {s && <GitActions key={s.id} session={s} />}
      {s && <Usage session={s} />}
      <IconButton label={theme === 'dark' ? 'Use light theme' : 'Use dark theme'} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
        {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
      </IconButton>
    </header>
  )
}

function GitActions({ session: s }: { session: Session }) {
  const { commit, push, removeWorktree } = useStore.getState()
  const { committed, pushed, pr } = s.git

  if (s.state === 'merged') {
    return (
      <div className="git">
        <span className="pr-chip">
          <GitPullRequest size={14} /> #{pr?.number} merged as <span className="mono">{s.mergedAs}</span>
        </span>
        <Button icon={<Trash2 size={14} />} onClick={() => removeWorktree(s.id)}>
          Remove worktree
        </Button>
      </div>
    )
  }
  if (s.state !== 'review') return null

  return (
    <div className="git">
      {!(pr && committed) && (
        <Button icon={committed ? <Check size={14} /> : <GitCommitHorizontal size={15} />} disabled={committed} onClick={() => commit(s.id)}>
          {committed ? 'Committed' : 'Commit'}
        </Button>
      )}
      {!(pr && pushed) && (
        <Button icon={pushed ? <Check size={14} /> : <Upload size={14} />} disabled={!committed || pushed} title={committed ? undefined : 'Commit first'} onClick={() => push(s.id)}>
          {pushed ? 'Pushed' : 'Push'}
        </Button>
      )}
      {pr ? (
        <span className="pr-chip" data-checks={pr.checks}>
          <GitPullRequest size={14} /> #{pr.number} {pr.draft ? 'draft' : 'open'}, checks {pr.checks}
        </span>
      ) : (
        <PullRequestForm session={s} />
      )}
    </div>
  )
}

function PullRequestForm({ session: s }: { session: Session }) {
  const openPullRequest = useStore((state) => state.openPullRequest)
  const [title, setTitle] = useState(s.title)
  const [body, setBody] = useState(() => {
    const last = s.items.findLast((i) => i.type === 'say')
    return last?.type === 'say' ? last.text : ''
  })
  const [draft, setDraft] = useState(false)
  const unsent = s.comments.filter((c) => c.status === 'draft').length
  const { committed, pushed } = s.git
  const first = !committed ? `Commits ${s.files.length} ${s.files.length === 1 ? 'file' : 'files'} and pushes ${s.branch} first.` : !pushed ? `Pushes ${s.branch} first.` : ''

  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <Button kind="primary" icon={<GitPullRequest size={14} />}>
          Open pull request
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="popover" align="end" sideOffset={6} collisionPadding={8}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              openPullRequest(s.id, draft)
            }}
          >
            <div className="pr-into">
              <span className="mono">{s.branch}</span> into <span className="mono">{projectById(s.projectId).base}</span>
              <Counts {...count(s.files)} />
            </div>
            <label>
              Title
              <input value={title} onChange={(e) => setTitle(e.target.value)} required />
            </label>
            <label>
              Description
              <textarea rows={5} value={body} onChange={(e) => setBody(e.target.value)} />
            </label>
            <label className="check">
              <input type="checkbox" checked={draft} onChange={(e) => setDraft(e.target.checked)} />
              <span>Open as draft</span>
            </label>
            {unsent > 0 && <p className="warn">{unsent === 1 ? '1 comment has' : `${unsent} comments have`} not been sent to the agent.</p>}
            <footer>
              <span>{first}</span>
              <Button kind="primary" type="submit" disabled={!title.trim()}>
                {draft ? 'Open draft' : 'Open pull request'}
              </Button>
            </footer>
          </form>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

function Usage({ session: s }: { session: Session }) {
  const { name, usage } = AGENTS[s.agent]
  return (
    <Popover.Root>
      <Popover.Trigger className="usage" aria-label={`${name} usage: ${usage.window}% of the 5-hour limit`}>
        {usage.window}% used
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="popover usage-pop" align="end" sideOffset={6} collisionPadding={8}>
          <h2>{name}</h2>
          <Meter label="5-hour limit" value={usage.window} note={`Resets at ${usage.resets}`} />
          <Meter label="Weekly limit" value={usage.week} note="Resets on Monday" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

function Meter({ label, value, note }: { label: string; value: number; note: string }) {
  return (
    <div className="meter">
      <span>{label}</span>
      <span>{value}%</span>
      <meter min={0} max={100} value={value} aria-label={label} />
      <small>{note}</small>
    </div>
  )
}
