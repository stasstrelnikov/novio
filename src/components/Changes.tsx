import { ChevronRight, MessageSquarePlus, Trash2 } from 'lucide-react'
import { Fragment, useState } from 'react'
import { AGENTS } from '../data/catalog'
import type { FileDiff, LineComment, Session } from '../data/types'
import { count, parse, type DiffLine } from '../diff'
import { useStore } from '../store'
import { Code } from './highlight'
import { Button, Counts, IconButton, Path, StateMark } from './ui'

const domId = (path: string) => `file-${path.replace(/[^a-z0-9]/gi, '-')}`
const STATUS = { M: 'Modified', A: 'Added', D: 'Deleted' }

export function Changes({ session: s }: { session: Session }) {
  const [closed, setClosed] = useState<string[]>([])
  const [listOpen, setListOpen] = useState(true)
  const toggleViewed = useStore((state) => state.toggleViewed)
  const reviewing = s.state === 'review'
  const drafts = s.comments.filter((c) => c.status === 'draft').length

  if (!s.files.length && !s.writing) {
    return (
      <div className="pane-empty">
        <h2>No changes yet</h2>
        <p>{AGENTS[s.agent].name} is still reading. Edits to this worktree appear here as they are made.</p>
      </div>
    )
  }

  const isClosed = (path: string) => closed.includes(path) || (reviewing && s.viewed.includes(path))

  return (
    <div className="changes">
      <div className="changes-scroll">
        <div className="files">
          <button type="button" className="files-head" aria-expanded={listOpen} onClick={() => setListOpen(!listOpen)}>
            <ChevronRight size={14} className="chev" />
            {s.files.length} {s.files.length === 1 ? 'file' : 'files'} changed
            {s.state === 'running' && <span>so far</span>}
            {reviewing && (
              <span>
                {s.viewed.length} of {s.files.length} viewed
              </span>
            )}
          </button>
          {listOpen && (
            <ul>
              {s.files.map((f) => (
                <li key={f.path}>
                  <button
                    type="button"
                    data-viewed={(reviewing && s.viewed.includes(f.path)) || undefined}
                    onClick={() => {
                      setClosed((all) => all.filter((p) => p !== f.path))
                      document.getElementById(domId(f.path))?.scrollIntoView({ block: 'start' })
                    }}
                  >
                    <b className={`status status-${f.status}`} title={STATUS[f.status]}>
                      {f.status}
                    </b>
                    <Path path={f.path} />
                    {s.comments.some((c) => c.file === f.path) && <span className="file-notes">{s.comments.filter((c) => c.file === f.path).length} comment{s.comments.filter((c) => c.file === f.path).length > 1 ? 's' : ''}</span>}
                    <Counts {...count([f])} />
                  </button>
                </li>
              ))}
              {s.writing && (
                <li className="writing">
                  <StateMark state="running" />
                  <Path path={s.writing} />
                  <span>writing</span>
                </li>
              )}
            </ul>
          )}
        </div>

        {s.files.map((f) => (
          <File
            key={f.path}
            file={f}
            session={s}
            closed={isClosed(f.path)}
            reviewing={reviewing}
            onToggle={() => {
              if (reviewing && s.viewed.includes(f.path)) toggleViewed(s.id, f.path)
              else setClosed((all) => (all.includes(f.path) ? all.filter((p) => p !== f.path) : [...all, f.path]))
            }}
          />
        ))}
      </div>
      {(reviewing && !s.git.pr) || drafts > 0 ? <SendBack session={s} drafts={drafts} /> : null}
    </div>
  )
}

function File({ file, session: s, closed, reviewing, onToggle }: { file: FileDiff; session: Session; closed: boolean; reviewing: boolean; onToggle: () => void }) {
  const [writingAt, setWritingAt] = useState<number | null>(null)
  const [cursor, setCursor] = useState(1)
  const { addComment, removeComment, toggleViewed } = useStore.getState()
  const lines = parse(file)
  const locked = s.state === 'merged'
  const lineNo = (l: DiffLine) => l.newNo ?? l.oldNo ?? 0
  const at = Math.min(cursor, lines.length - 1)

  const move = (el: HTMLElement, by: number) => {
    let next = at + by
    while (lines[next]?.kind === 'hunk') next += by
    if (!lines[next]) return
    setCursor(next)
    el.querySelectorAll<HTMLElement>('[data-line]')[next]?.scrollIntoView({ block: 'nearest' })
  }

  const commentsOn = (l: DiffLine) => s.comments.filter((c) => c.file === file.path && c.line === lineNo(l) && c.code === l.text)

  return (
    <article className="file" id={domId(file.path)}>
      <header className="file-head">
        <button type="button" aria-expanded={!closed} onClick={onToggle} aria-label={`${closed ? 'Show' : 'Hide'} ${file.path}`}>
          <ChevronRight size={14} className="chev" />
          <Path path={file.path} />
        </button>
        <Counts {...count([file])} />
        {reviewing && (
          <label className="check">
            <input type="checkbox" checked={s.viewed.includes(file.path)} onChange={() => toggleViewed(s.id, file.path)} />
            <span>Viewed</span>
          </label>
        )}
      </header>
      {!closed && (
        <div
          className="diff-body"
          tabIndex={0}
          role="group"
          aria-label={`Diff of ${file.path}. Arrow keys move between lines${locked ? '' : ', Enter comments on one'}.`}
          onKeyDown={(e) => {
            if (e.target !== e.currentTarget) return
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              move(e.currentTarget, e.key === 'ArrowDown' ? 1 : -1)
            }
            if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey && !locked) {
              e.preventDefault()
              setWritingAt(at)
            }
          }}
        >
          <div className="diff-lines">
            {lines.map((l, i) => (
              <Fragment key={i}>
                <div className={`line line-${l.kind}`} data-line data-cursor={i === at || undefined}>
                  <span className="num">{l.oldNo}</span>
                  <span className="num">{l.newNo}</span>
                  <span className="sign">{l.kind === 'add' ? '+' : l.kind === 'del' ? '−' : ''}</span>
                  <code>{l.kind === 'hunk' ? l.text : <Code text={l.text} />}</code>
                  {l.kind !== 'hunk' && !locked && (
                    <button type="button" tabIndex={-1} className="line-comment" aria-label={`Comment on line ${lineNo(l)}`} title="Comment on this line" onClick={() => setWritingAt(i)}>
                      <MessageSquarePlus size={13} />
                    </button>
                  )}
                </div>
                {commentsOn(l).map((c) => (
                  <Comment key={c.id} comment={c} agent={AGENTS[s.agent].name} onRemove={() => removeComment(s.id, c.id)} />
                ))}
                {writingAt === i && (
                  <CommentForm
                    line={lineNo(l)}
                    onCancel={() => setWritingAt(null)}
                    onSave={(text) => {
                      addComment(s.id, { file: file.path, line: lineNo(l), code: l.text, text })
                      setWritingAt(null)
                    }}
                  />
                )}
              </Fragment>
            ))}
          </div>
        </div>
      )}
    </article>
  )
}

function Comment({ comment: c, agent, onRemove }: { comment: LineComment; agent: string; onRemove: () => void }) {
  return (
    <div className="comment" data-status={c.status}>
      <p>{c.text}</p>
      <footer>
        <span>{c.status === 'draft' ? 'Not sent yet' : c.status === 'sent' ? `Sent to ${agent}` : `${agent} replied in the session`}</span>
        {c.status === 'draft' && (
          <IconButton label="Delete comment" onClick={onRemove}>
            <Trash2 size={13} />
          </IconButton>
        )}
      </footer>
    </div>
  )
}

function CommentForm({ line, onSave, onCancel }: { line: number; onSave: (text: string) => void; onCancel: () => void }) {
  const [text, setText] = useState('')
  return (
    <form
      className="comment comment-form"
      onSubmit={(e) => {
        e.preventDefault()
        if (text.trim()) onSave(text.trim())
      }}
    >
      <textarea
        autoFocus
        rows={2}
        value={text}
        aria-label={`Comment on line ${line}`}
        placeholder={`What should change on line ${line}?`}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key === 'Escape') onCancel()
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            e.currentTarget.form!.requestSubmit()
          }
        }}
      />
      <footer>
        <Button kind="primary" type="submit" disabled={!text.trim()}>
          Add comment
        </Button>
        <Button kind="quiet" onClick={onCancel}>
          Cancel
        </Button>
      </footer>
    </form>
  )
}

function SendBack({ session: s, drafts }: { session: Session; drafts: number }) {
  const [note, setNote] = useState('')
  const send = useStore((state) => state.send)
  const agent = AGENTS[s.agent].name
  const pending = s.items.some((i) => i.type === 'approval' && !i.approval.decision)
  const what = drafts ? `${drafts} ${drafts === 1 ? 'comment' : 'comments'}` : 'feedback'
  return (
    <form
      className="send-back"
      onSubmit={(e) => {
        e.preventDefault()
        send(s.id, note.trim() || (drafts === 1 ? 'Please address this comment.' : 'Please address these comments.'))
        setNote('')
      }}
    >
      <input value={note} onChange={(e) => setNote(e.target.value)} aria-label="Overall feedback" placeholder={drafts ? 'Add an overall note (optional)' : 'Comment on a line, or write overall feedback'} />
      <Button type="submit" disabled={!drafts && !note.trim()}>
        {pending ? `Deny and send ${what}` : `Send ${what} to ${agent}`}
      </Button>
    </form>
  )
}
