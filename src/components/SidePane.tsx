import { ChevronDown, ChevronUp } from 'lucide-react'
import { Tabs } from 'radix-ui'
import { useEffect, useRef } from 'react'
import type { Session } from '../data/types'
import { count } from '../diff'
import { defaultLayout, useStore } from '../store'
import { Changes } from './Changes'
import { Preview } from './Preview'
import { Counts, IconButton, Splitter } from './ui'

export function SidePane({ session: s }: { session: Session }) {
  const tab = useStore((state) => state.sideTab)
  const layout = useStore((state) => state.layouts[s.id]) ?? defaultLayout(s)
  const { setSideTab, setLayout } = useStore.getState()

  return (
    <Tabs.Root className="side" value={tab} onValueChange={(value) => setSideTab(value as typeof tab)}>
      <div className="pane-head">
        <Tabs.List className="tabs" aria-label="Worktree">
          <Tabs.Trigger value="changes">
            Changes {s.files.length > 0 && <Counts {...count(s.files)} />}
          </Tabs.Trigger>
          <Tabs.Trigger value="preview">
            Preview {s.preview && <span className="mono dim">:{s.preview.port}</span>}
          </Tabs.Trigger>
        </Tabs.List>
      </div>
      <Tabs.Content value="changes" className="side-top" tabIndex={-1}>
        <Changes key={s.id} session={s} />
      </Tabs.Content>
      <Tabs.Content value="preview" className="side-top" tabIndex={-1}>
        <Preview key={s.id} session={s} />
      </Tabs.Content>
      {layout.term > 0 && (
        <Splitter
          axis="y"
          label="Resize terminal"
          value={layout.term}
          min={90}
          max={560}
          step={24}
          measure={(e, box) => box.bottom - e.clientY - 32}
          onChange={(term) => setLayout(s.id, { term })}
        />
      )}
      <Terminal session={s} height={layout.term} onToggle={() => setLayout(s.id, { term: layout.term ? 0 : 220 })} />
    </Tabs.Root>
  )
}

function Terminal({ session: s, height, onToggle }: { session: Session; height: number; onToggle: () => void }) {
  const out = useRef<HTMLPreElement>(null)
  useEffect(() => {
    out.current?.scrollTo({ top: out.current.scrollHeight })
  }, [s.term.lines, height, s.id])
  const last = s.term.lines.at(-1)
  return (
    <section className="terminal" aria-label="Terminal">
      <header>
        <h2>Terminal</h2>
        <span className="mono">{height ? s.term.title : last}</span>
        <IconButton label={height ? 'Collapse terminal' : 'Expand terminal'} aria-expanded={height > 0} onClick={onToggle}>
          {height ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
        </IconButton>
      </header>
      {height > 0 && (
        <pre ref={out} tabIndex={0} style={{ height }}>
          {s.term.lines.map((line, i) => (
            <div key={i} className={line.startsWith('$') ? 'term-cmd' : /error|failed:/i.test(line) || line.includes('already allocated') ? 'term-err' : undefined}>
              {line || ' '}
            </div>
          ))}
        </pre>
      )}
    </section>
  )
}
