import { ArrowUp, FileText, Image, Paperclip, Square, SquareTerminal, X } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { useRef, useState } from 'react'
import { AGENTS } from '../data/catalog'
import type { Session } from '../data/types'
import { useStore } from '../store'
import { AgentMenu, ModeMenu } from './menus'
import { IconButton } from './ui'

const drafts = new Map<string, string>()
/** Lets the approval shortcut know a half-typed reply exists. */
export const hasDraft = (id: string) => Boolean(drafts.get(id)?.trim())

export function AttachMenu({ onAttach, withSession }: { onAttach: (name: string) => void; withSession?: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          for (const file of e.target.files ?? []) onAttach(file.name)
          e.target.value = ''
        }}
      />
      <DropdownMenu.Root>
        <DropdownMenu.Trigger className="icon-btn" aria-label="Attach" title="Attach">
          <Paperclip size={15} />
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content className="menu" side="top" align="start" sideOffset={6}>
            <DropdownMenu.Item className="menu-item" onSelect={() => input.current?.click()}>
              <FileText size={14} /> Files…
            </DropdownMenu.Item>
            {withSession && (
              <>
                <DropdownMenu.Item className="menu-item" onSelect={() => onAttach('Terminal output')}>
                  <SquareTerminal size={14} /> Terminal output
                </DropdownMenu.Item>
                <DropdownMenu.Item className="menu-item" onSelect={() => onAttach('Preview screenshot')}>
                  <Image size={14} /> Preview screenshot
                </DropdownMenu.Item>
              </>
            )}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </>
  )
}

export function Attachments({ names, onRemove }: { names: string[]; onRemove: (name: string) => void }) {
  if (!names.length) return null
  return (
    <ul className="attachments">
      {names.map((name) => (
        <li key={name}>
          {name}
          <button type="button" aria-label={`Remove ${name}`} onClick={() => onRemove(name)}>
            <X size={12} />
          </button>
        </li>
      ))}
    </ul>
  )
}

export function Composer({ session: s }: { session: Session }) {
  const [text, setTextState] = useState(() => drafts.get(s.id) ?? '')
  const [attached, setAttached] = useState<string[]>([])
  const { send, stop, setAgent, setMode } = useStore.getState()
  const agent = AGENTS[s.agent].name
  const pending = s.items.some((i) => i.type === 'approval' && !i.approval.decision)
  const comments = s.comments.filter((c) => c.status === 'draft').length

  const setText = (value: string) => {
    drafts.set(s.id, value)
    setTextState(value)
  }
  const submit = () => {
    if (!text.trim()) return
    send(s.id, text.trim(), attached.length ? attached : undefined)
    setText('')
    setAttached([])
  }

  const placeholder = pending
    ? `Or tell ${agent} what to do instead`
    : s.state === 'running'
      ? `Interrupt ${agent} with a correction`
      : s.state === 'failed'
        ? `Tell ${agent} how to get past this`
        : `Reply to ${agent}`

  const note = pending && text.trim() ? 'Sending this denies the request above.' : comments > 0 && text.trim() ? `Sends with ${comments} line ${comments === 1 ? 'comment' : 'comments'}.` : ''

  return (
    <div className="composer">
      <Attachments names={attached} onRemove={(name) => setAttached(attached.filter((n) => n !== name))} />
      <textarea
        id="composer"
        rows={2}
        value={text}
        aria-label={`Message ${agent}`}
        placeholder={placeholder}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && text.trim()) {
            e.preventDefault()
            e.stopPropagation()
            submit()
          }
        }}
      />
      {note && <p className="composer-note">{note}</p>}
      <div className="composer-bar">
        <AgentMenu agent={s.agent} model={s.model} onChange={(a, m) => setAgent(s.id, a, m)} />
        <ModeMenu mode={s.mode} onChange={(m) => setMode(s.id, m)} />
        <AttachMenu withSession onAttach={(name) => setAttached((all) => (all.includes(name) ? all : [...all, name]))} />
        <span className="spring" />
        {s.state === 'running' && !text.trim() ? (
          <IconButton label={`Stop ${agent}`} className="send" onClick={() => stop(s.id)}>
            <Square size={12} fill="currentColor" />
          </IconButton>
        ) : (
          <IconButton label="Send message" className="send" disabled={!text.trim()} onClick={submit}>
            <ArrowUp size={16} />
          </IconButton>
        )}
      </div>
    </div>
  )
}
