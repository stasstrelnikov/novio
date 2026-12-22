import { ChevronRight, Laptop, PanelLeft, Plus, Server } from 'lucide-react'
import { AGENTS, HOSTS, PROJECTS } from '../data/catalog'
import type { Session } from '../data/types'
import { attention, useStore } from '../store'
import { Button, IconButton, Kbd, mod, STATE_LABEL, StateMark } from './ui'

export function Rail() {
  const sessions = useStore((s) => s.sessions)
  const projectId = useStore((s) => s.projectId)
  const sessionId = useStore((s) => s.sessionId)
  const { open, openNext, setRail } = useStore.getState()
  const { needs, review, failed } = attention(sessions)

  return (
    <nav className="rail" aria-label="Tasks">
      <header className="rail-top">
        <span className="lights" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <IconButton label={`Hide task list (${mod} B)`} onClick={() => setRail(false)}>
          <PanelLeft size={16} />
        </IconButton>
      </header>

      <div className="attention">
        <button type="button" className="attention-main" data-active={needs.length > 0 || undefined} disabled={!needs.length} onClick={() => openNext('needs')}>
          {needs.length > 0 && <strong>{needs.length}</strong>}
          <span aria-live="polite">{needs.length === 0 ? 'Nothing needs you' : needs.length === 1 ? 'needs you' : 'need you'}</span>
          {needs.length > 0 && <Kbd keys={[mod, 'J']} />}
        </button>
        <div className="attention-rest">
          <button type="button" disabled={!review.length} onClick={() => openNext('review')}>
            {review.length} to review
          </button>
          <button type="button" disabled={!failed.length} onClick={() => openNext('failed')}>
            {failed.length} failed
          </button>
        </div>
      </div>

      <div className="rail-scroll">
        {HOSTS.map((host) => (
          <section key={host.id} aria-label={host.name}>
            <h2 className="host">
              {host.kind === 'local' ? <Laptop size={14} /> : <Server size={14} />}
              {host.name}
              {host.kind === 'ssh' && <span>over SSH</span>}
            </h2>
            {PROJECTS.filter((p) => p.hostId === host.id).map((project) => {
              const own = sessions.filter((s) => s.projectId === project.id)
              const waiting = own.filter((s) => s.state === 'needs').length
              const expanded = project.id === projectId
              return (
                <div key={project.id}>
                  <button type="button" className="project" aria-expanded={expanded} onClick={() => open(project.id)}>
                    <ChevronRight size={14} />
                    <span>{project.name}</span>
                    {waiting > 0 && !expanded && <b className="badge" aria-label={`${waiting} need you`}>{waiting}</b>}
                    <em>{own.length === 0 ? 'No tasks' : own.length}</em>
                  </button>
                  {expanded && own.length > 0 && (
                    <ul className="rows">
                      {own.map((s) => (
                        <Row key={s.id} session={s} current={s.id === sessionId} onOpen={() => open(s.projectId, s.id)} />
                      ))}
                    </ul>
                  )}
                </div>
              )
            })}
          </section>
        ))}
      </div>

      <footer className="rail-foot">
        <Button icon={<Plus size={16} />} keys={['C']} onClick={() => open(projectId, null)} aria-current={sessionId === null || undefined}>
          New task
        </Button>
      </footer>
    </nav>
  )
}

function Row({ session: s, current, onOpen }: { session: Session; current: boolean; onOpen: () => void }) {
  const label = s.state === 'review' && s.git.pr ? `PR #${s.git.pr.number}` : STATE_LABEL[s.state]
  return (
    <li>
      <button type="button" className="row" data-state={s.git.pr && s.state === 'review' ? 'shipped' : s.state} aria-current={current || undefined} onClick={onOpen}>
        <StateMark state={s.state} />
        <span className="row-line">
          <span className="row-title" title={s.title}>
            {s.title}
          </span>
          <time>{s.when}</time>
        </span>
        <span className="row-branch">{s.branch}</span>
        <span className="row-line">
          <span className="row-agent">
            {AGENTS[s.agent].name} · {s.model}
          </span>
          <span className="row-state">{label}</span>
        </span>
      </button>
    </li>
  )
}
