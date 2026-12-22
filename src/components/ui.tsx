import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import type { SessionState } from '../data/types'
import { useStore } from '../store'

const isMac = /Mac|iPhone|iPad/.test(navigator.platform)
export const mod = isMac ? '⌘' : 'Ctrl'
export const isMod = (e: { metaKey: boolean; ctrlKey: boolean }) => (isMac ? e.metaKey : e.ctrlKey)

export function Kbd({ keys }: { keys: string[] }) {
  return (
    <kbd className="kbd" aria-hidden="true">
      {keys.map((k) => (
        <span key={k}>{k}</span>
      ))}
    </kbd>
  )
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  kind?: 'primary' | 'plain' | 'quiet'
  icon?: ReactNode
  keys?: string[]
}

export function Button({ kind = 'plain', icon, keys, children, className = '', ...rest }: ButtonProps) {
  return (
    <button type="button" className={`btn btn-${kind} ${className}`} {...rest}>
      {icon}
      {children && <span>{children}</span>}
      {keys && <Kbd keys={keys} />}
    </button>
  )
}

export function IconButton({ label, children, className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button type="button" className={`icon-btn ${className}`} aria-label={label} title={label} {...rest}>
      {children}
    </button>
  )
}

export const STATE_LABEL: Record<SessionState, string> = {
  running: 'Running',
  needs: 'Needs you',
  review: 'Ready for review',
  failed: 'Failed',
  merged: 'Merged',
}

/** Each state has its own silhouette, so the list reads without color. */
export function StateMark({ state }: { state: SessionState }) {
  return (
    <svg className={`mark mark-${state}`} viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      {state === 'running' && (
        <>
          <circle cx="8" cy="8" r="6" className="mark-track" />
          <path d="M8 2a6 6 0 0 1 6 6" className="mark-spin" />
        </>
      )}
      {state === 'needs' && (
        <>
          <circle cx="8" cy="8" r="7.5" className="mark-fill" />
          <path d="M8 4.2v4.6M8 11.4v.3" className="mark-ink" />
        </>
      )}
      {state === 'review' && (
        <>
          <rect x="2" y="2" width="12" height="12" rx="3" />
          <path d="M8 4.6v4M6 6.6h4M6 11h4" />
        </>
      )}
      {state === 'failed' && <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />}
      {state === 'merged' && (
        <>
          <circle cx="4" cy="3.5" r="1.8" />
          <circle cx="4" cy="12.5" r="1.8" />
          <circle cx="12" cy="9" r="1.8" />
          <path d="M4 5.3v5.4M4 5.3c.4 2.6 2.6 3.7 6.2 3.7" />
        </>
      )}
    </svg>
  )
}

export function Counts({ add, del }: { add: number; del: number }) {
  return (
    <span className="counts">
      <span className="add" aria-label={`${add} additions`}>{add > 0 && `+${add}`}</span>
      <span className="del" aria-label={`${del} deletions`}>{del > 0 && `−${del}`}</span>
    </span>
  )
}

/** Renders `code` spans inside otherwise plain prose. */
export function Prose({ text }: { text: string }) {
  return text.split('`').map((part, i) => (i % 2 ? <code key={i}>{part}</code> : part))
}

export function Path({ path }: { path: string }) {
  const cut = path.lastIndexOf('/') + 1
  return (
    <span className="path" title={path}>
      <span className="path-dir">{path.slice(0, cut)}</span>
      <span className="path-name">{path.slice(cut)}</span>
    </span>
  )
}

export function CopyText({ value, children, label, className = '' }: { value: string; children: ReactNode; label: string; className?: string }) {
  const notify = useStore((s) => s.notify)
  return (
    <button
      type="button"
      className={`copy ${className}`}
      title={`${value}\nClick to copy`}
      aria-label={`Copy ${label}: ${value}`}
      onClick={() =>
        navigator.clipboard.writeText(value).then(
          () => notify({ text: `Copied ${label}` }),
          () => notify({ text: `Could not copy. Select the ${label} and copy it by hand.` }),
        )
      }
    >
      {children}
    </button>
  )
}

export function useElapsed(since?: number) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!since) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [since])
  if (!since) return ''
  const secs = Math.max(0, Math.floor((now - since) / 1000))
  return `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`
}

export function useMedia(query: string) {
  const [match, setMatch] = useState(() => matchMedia(query).matches)
  useEffect(() => {
    const media = matchMedia(query)
    const update = () => setMatch(media.matches)
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [query])
  return match
}

interface SplitterProps {
  axis: 'x' | 'y'
  label: string
  value: number
  min: number
  max: number
  step: number
  /** Turns a pointer position into a value. */
  measure: (e: PointerEvent, parent: DOMRect) => number
  onChange: (value: number) => void
}

export function Splitter({ axis, label, value, min, max, step, measure, onChange }: SplitterProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [dragging, setDragging] = useState(false)
  const clamp = (v: number) => Math.min(max, Math.max(min, v))
  return (
    <div
      ref={ref}
      role="separator"
      tabIndex={0}
      aria-label={label}
      aria-orientation={axis === 'x' ? 'vertical' : 'horizontal'}
      aria-valuenow={Math.round(value * (axis === 'x' ? 100 : 1))}
      aria-valuemin={Math.round(min * (axis === 'x' ? 100 : 1))}
      aria-valuemax={Math.round(max * (axis === 'x' ? 100 : 1))}
      className={`splitter splitter-${axis}`}
      data-dragging={dragging || undefined}
      onPointerDown={(e) => {
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
        setDragging(true)
      }}
      onPointerMove={(e) => {
        if (dragging) onChange(clamp(measure(e.nativeEvent, ref.current!.parentElement!.getBoundingClientRect())))
      }}
      onPointerUp={() => setDragging(false)}
      onPointerCancel={() => setDragging(false)}
      onKeyDown={(e) => {
        const grow = axis === 'x' ? 'ArrowLeft' : 'ArrowUp'
        const shrink = axis === 'x' ? 'ArrowRight' : 'ArrowDown'
        if (e.key !== grow && e.key !== shrink) return
        e.preventDefault()
        onChange(clamp(value + (e.key === grow ? step : -step)))
      }}
    />
  )
}
