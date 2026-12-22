import { ArrowDown, Check, ChevronRight, CircleSlash, FilePen, FilePlus2, FileSearch, FileX2, ListChecks, Paperclip, RotateCw, Search } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AGENTS, MODES } from '../data/catalog'
import type { Approval, Item, Session } from '../data/types'
import { count, parse } from '../diff'
import { useStore } from '../store'
import { Composer } from './Composer'
import { Code } from './highlight'
import { Button, Counts, mod, Path, Prose, StateMark, useElapsed } from './ui'

const STEP_ICON = { Read: FileSearch, Searched: Search, Edited: FilePen, Created: FilePlus2, Deleted: FileX2, Planned: ListChecks }

export function Transcript({ session: s }: { session: Session }) {
  const scroller = useRef<HTMLDivElement>(null)
  const pinned = useRef(true)
  const open = useStore((state) => state.open)
  const [away, setAway] = useState(false)
  const pending = s.items.some((i) => i.type === 'approval' && !i.approval.decision)

  const toEnd = (behavior: ScrollBehavior = 'auto') => scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior })

  useLayoutEffect(() => {
    if (pinned.current) toEnd()
  }, [s.items])

  useEffect(() => {
    const inner = scroller.current!.firstElementChild!
    const observer = new ResizeObserver(() => pinned.current && toEnd())
    observer.observe(inner)
    observer.observe(scroller.current!)
    return () => observer.disconnect()
  }, [])

  return (
    <section className="session" aria-label="Session">
      <header className="pane-head">
        <h1 title={s.title}>{s.title}</h1>
      </header>
      <div
        ref={scroller}
        className="transcript"
        tabIndex={0}
        role="log"
        aria-label="Transcript"
        onScroll={(e) => {
          const el = e.currentTarget
          const end = el.scrollHeight - el.scrollTop - el.clientHeight < 48
          pinned.current = end
          setAway(!end)
        }}
      >
        <div className="transcript-inner">
          {s.items.map((item) => (
            <Entry key={item.id} item={item} session={s} />
          ))}
          {s.state === 'running' && s.items.at(-1)?.type !== 'run' && (
            <p className="working">
              <StateMark state="running" />
              {AGENTS[s.agent].name} is working
            </p>
          )}
        </div>
      </div>
      <div className="dock">
        {away && (
          <button
            type="button"
            className="to-end"
            data-pending={pending || undefined}
            onClick={() => {
              pinned.current = true
              toEnd('smooth')
            }}
          >
            {pending ? 'Your decision is below' : 'Jump to latest'}
            <ArrowDown size={13} />
          </button>
        )}
        {s.state === 'merged' ? (
          <div className="closed">
            <p>This branch is merged, so the session is read-only.</p>
            <Button onClick={() => open(s.projectId, null)}>Start a follow-up task</Button>
          </div>
        ) : (
          <Composer key={s.id} session={s} />
        )}
      </div>
    </section>
  )
}

function Entry({ item, session }: { item: Item; session: Session }) {
  switch (item.type) {
    case 'user':
      return (
        <div className="entry-user">
          <p>{item.text}</p>
          {item.comments?.map((c) => (
            <blockquote key={c.id}>
              <cite>
                {c.file.split('/').at(-1)}:{c.line}
              </cite>
              {c.text}
            </blockquote>
          ))}
          {item.attached?.map((name) => (
            <span key={name} className="attached">
              <Paperclip size={12} /> {name}
            </span>
          ))}
        </div>
      )
    case 'say':
      return <Say text={item.text} live={item.live} />
    case 'step': {
      const Icon = STEP_ICON[item.verb]
      return (
        <div className="entry-step">
          <Icon size={14} />
          <span>{item.verb}</span>
          {item.target.includes('/') || item.target.includes('.') ? <Path path={item.target} /> : <span className="path">{item.target}</span>}
          {item.meta && <em>{item.meta}</em>}
        </div>
      )
    }
    case 'run':
      return <Run item={item} />
    case 'event':
      return <p className="entry-event">{item.text}</p>
    case 'approval':
      return item.approval.decision ? <Decided approval={item.approval} /> : <ApprovalCard approval={item.approval} session={session} />
    case 'error':
      return <Failure item={item} session={session} />
  }
}

function Say({ text, live }: { text: string; live?: boolean }) {
  const words = text.split(' ')
  const animate = live && !matchMedia('(prefers-reduced-motion: reduce)').matches
  const [shown, setShown] = useState(animate ? 1 : words.length)
  const done = shown >= words.length
  useEffect(() => {
    if (done) return
    const timer = setInterval(() => setShown((n) => n + 1), 38)
    return () => clearInterval(timer)
  }, [done])
  return (
    <p className="entry-say">
      <Prose text={done ? text : words.slice(0, shown).join(' ')} />
    </p>
  )
}

function Run({ item }: { item: Extract<Item, { type: 'run' }> }) {
  const live = item.status === 'running'
  const [open, setOpen] = useState(false)
  const elapsed = useElapsed(live ? item.startedAt : undefined)
  const lines = item.out.length
  const tail = live && !open ? item.out.slice(-2) : []
  return (
    <div className="entry-run" data-status={item.status}>
      <button type="button" aria-expanded={open} disabled={!lines} onClick={() => setOpen(!open)}>
        <ChevronRight size={14} className="chev" />
        <code title={item.cmd}>{item.cmd}</code>
        {lines > 0 && <span className="run-lines">{lines} lines</span>}
        <span className="run-status">{live ? elapsed : item.status === 'ok' ? <><Check size={13} aria-label="Succeeded" /> {item.secs}s</> : 'Failed'}</span>
      </button>
      {(open || tail.length > 0) && <pre tabIndex={open ? 0 : undefined}>{(open ? item.out : tail).join('\n')}</pre>}
    </div>
  )
}

function Decided({ approval }: { approval: Approval }) {
  const allowed = approval.decision === 'allowed'
  return (
    <div className="entry-step entry-decided">
      {allowed ? <Check size={14} /> : <CircleSlash size={14} />}
      <span>You {approval.decision}</span>
      <span className="path">{approval.command ?? approval.file?.path}</span>
      {approval.always && <em>and {approval.scope} from now on</em>}
    </div>
  )
}

function ApprovalCard({ approval: a, session: s }: { approval: Approval; session: Session }) {
  const decide = useStore((state) => state.decide)
  const agent = AGENTS[s.agent].name
  const [always, setAlways] = useState(false)
  return (
    <section className="approval" aria-label={`${agent} needs your approval`}>
      <header>
        <StateMark state="needs" />
        <h2>{a.title}</h2>
        <span>{agent} is waiting</span>
      </header>
      {a.command && <pre className="approval-cmd">{a.command}</pre>}
      {a.file && (
        <div className="approval-edit">
          <div className="approval-file">
            <Path path={a.file.path} />
            <Counts {...count([a.file])} />
          </div>
          <div className="diff-body" tabIndex={0} role="group" aria-label="Proposed edit">
            <div className="diff-lines">
              {parse(a.file).map((l, i) => (
                <div key={i} className={`line line-${l.kind}`}>
                  <span className="num">{l.newNo ?? l.oldNo}</span>
                  <span className="sign">{l.kind === 'add' ? '+' : l.kind === 'del' ? '−' : ''}</span>
                  <code>
                    <Code text={l.text} />
                  </code>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      <p>{a.reason}</p>
      <dl>
        <dt>{a.kind === 'command' ? 'Runs in' : 'Worktree'}</dt>
        <dd className="mono">{s.path}</dd>
        <dt>Why it asked</dt>
        <dd>{a.rule || MODES[s.mode].hint}</dd>
      </dl>
      <label className="check">
        <input type="checkbox" checked={always} onChange={(e) => setAlways(e.target.checked)} />
        <span>
          Allow <code>{a.scope}</code> for the rest of this session
        </span>
      </label>
      <footer>
        <Button kind="primary" keys={[mod, '↵']} onClick={() => decide(s.id, 'allowed', always)}>
          Allow
        </Button>
        <Button keys={[mod, '⌫']} onClick={() => decide(s.id, 'denied')}>
          Deny
        </Button>
      </footer>
    </section>
  )
}

function Failure({ item, session: s }: { item: Extract<Item, { type: 'error' }>; session: Session }) {
  const retry = useStore((state) => state.retry)
  const settled = s.state !== 'failed'
  return (
    <section className="failure" aria-label="Failed" data-settled={settled || undefined}>
      <header>
        <StateMark state="failed" />
        <h2>{item.title}</h2>
      </header>
      <p>{item.detail}</p>
      <div className="failure-cmd">
        <div>
          <code>{item.cmd}</code>
          <span>{item.exit}</span>
        </div>
        <pre tabIndex={0}>{item.out.join('\n')}</pre>
      </div>
      {!settled && (
        <footer>
          <Button kind="primary" icon={<RotateCw size={14} />} onClick={() => retry(s.id)}>
            Retry in this worktree
          </Button>
          <Button onClick={() => document.getElementById('composer')?.focus()}>Retry with instructions</Button>
        </footer>
      )}
    </section>
  )
}
