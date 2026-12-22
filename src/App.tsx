import { useEffect } from 'react'
import { hasDraft } from './components/Composer'
import { NewTask } from './components/NewTask'
import { Rail } from './components/Rail'
import { SidePane } from './components/SidePane'
import { TopBar } from './components/TopBar'
import { Transcript } from './components/Transcript'
import { Button, isMod, Splitter, useMedia } from './components/ui'
import { defaultLayout, useStore } from './store'

export function App() {
  const { sessions, projectId, sessionId, railOpen, narrowPane } = useStore()
  const { setLayout, setNarrowPane, setRail } = useStore.getState()
  const session = sessions.find((s) => s.id === sessionId)
  const saved = useStore((s) => (session ? s.layouts[session.id] : undefined))
  const narrow = useMedia('(max-width: 1099px)')
  const compact = useMedia('(max-width: 859px)')

  useShortcuts()

  const layout = saved ?? (session && defaultLayout(session))

  return (
    <div className="app" data-rail={railOpen || undefined} data-narrow={narrow || undefined}>
      {railOpen && <Rail />}
      {railOpen && compact && <button type="button" className="scrim" aria-label="Close task list" onClick={() => setRail(false)} />}
      <div className="stage">
        <TopBar session={session} />
        {!session ? (
          <NewTask key={projectId} projectId={projectId} empty={!sessions.some((s) => s.projectId === projectId)} />
        ) : (
          <main className="work" style={{ '--side': layout!.side } as React.CSSProperties}>
            {narrow && (
              <div className="pane-switch" role="group" aria-label="Pane">
                <button type="button" aria-pressed={narrowPane === 'session'} onClick={() => setNarrowPane('session')}>
                  Session
                </button>
                <button type="button" aria-pressed={narrowPane === 'side'} onClick={() => setNarrowPane('side')}>
                  Changes and terminal
                </button>
              </div>
            )}
            {(!narrow || narrowPane === 'session') && <Transcript key={session.id} session={session} />}
            {!narrow && (
              <Splitter
                axis="x"
                label="Resize review pane"
                value={layout!.side}
                min={0.3}
                max={0.7}
                step={0.03}
                measure={(e, box) => (box.right - e.clientX) / box.width}
                onChange={(side) => setLayout(session.id, { side })}
              />
            )}
            {(!narrow || narrowPane === 'side') && <SidePane session={session} />}
          </main>
        )}
      </div>
      <Toast />
    </div>
  )
}

function Toast() {
  const toast = useStore((s) => s.toast)
  const notify = useStore((s) => s.notify)
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => notify(null), toast.undo ? 8000 : 2600)
    return () => clearTimeout(timer)
  }, [toast, notify])
  return (
    <div className="toast-region" role="status">
      {toast && (
        <div className="toast">
          {toast.text}
          {toast.undo && (
            <Button
              kind="quiet"
              onClick={() => {
                toast.undo!()
                notify(null)
              }}
            >
              Undo
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const state = useStore.getState()
      const target = e.target as HTMLElement
      const typing = target.matches('input:not([type=checkbox]), textarea, select')
      const take = (action: () => void) => {
        e.preventDefault()
        action()
      }
      if (!isMod(e)) {
        if (e.key.toLowerCase() === 'c' && !typing && !e.altKey && !e.metaKey && !e.ctrlKey && !target.closest('[role=menu], [role=dialog]')) {
          take(() => state.open(state.projectId, null))
        }
        return
      }
      const key = e.key.toLowerCase()
      if (key === 'j') take(() => state.openNext('needs'))
      if (key === 'b') take(() => state.setRail(!state.railOpen))
      if (key === 'enter' || key === 'backspace') {
        const session = state.sessions.find((s) => s.id === state.sessionId)
        const pending = session?.items.some((i) => i.type === 'approval' && !i.approval.decision)
        if (!session || !pending || hasDraft(session.id) || (typing && target.id !== 'composer')) return
        take(() => state.decide(session.id, key === 'enter' ? 'allowed' : 'denied'))
      }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])
}
