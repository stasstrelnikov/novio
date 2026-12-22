import { create } from 'zustand'
import { AGENTS, PROJECTS, projectById } from './data/catalog'
import { defaultFollowUp, makeSessions, newTaskScript, uid, withId } from './data/sessions'
import type { AgentId, Beat, Item, LineComment, PermissionMode, Session } from './data/types'

export interface Layout {
  /** Right pane share of the space beside the rail. */
  side: number
  /** Terminal height in px. 0 means collapsed to its header. */
  term: number
}

interface View {
  projectId: string
  /** Null shows the new task screen. */
  sessionId: string | null
}

interface Toast {
  text: string
  undo?: () => void
}

interface State extends View {
  sessions: Session[]
  theme: 'light' | 'dark'
  railOpen: boolean
  sideTab: 'changes' | 'preview'
  /** Which pane shows when the window is too narrow for both. */
  narrowPane: 'session' | 'side'
  layouts: Record<string, Layout>
  toast: Toast | null

  open: (projectId: string, sessionId?: string | null) => void
  openNext: (want: 'needs' | 'review' | 'failed') => void
  setTheme: (theme: 'light' | 'dark') => void
  setRail: (open: boolean) => void
  setSideTab: (tab: 'changes' | 'preview') => void
  setNarrowPane: (pane: 'session' | 'side') => void
  setLayout: (id: string, layout: Partial<Layout>) => void
  notify: (toast: Toast | null) => void

  decide: (id: string, decision: 'allowed' | 'denied', always?: boolean) => void
  send: (id: string, text: string, attached?: string[]) => void
  stop: (id: string) => void
  retry: (id: string) => void
  setAgent: (id: string, agent: AgentId, model: string) => void
  setMode: (id: string, mode: PermissionMode) => void
  startTask: (task: { projectId: string; prompt: string; agent: AgentId; model: string; mode: PermissionMode }) => void
  startServer: (id: string) => void
  removeWorktree: (id: string) => void

  addComment: (id: string, comment: Pick<LineComment, 'file' | 'line' | 'code' | 'text'>) => void
  removeComment: (id: string, commentId: string) => void
  toggleViewed: (id: string, path: string) => void
  commit: (id: string) => void
  push: (id: string) => void
  openPullRequest: (id: string, draft: boolean) => void
}

export const defaultLayout = (session: Session): Layout => {
  switch (session.state) {
    case 'review':
      return { side: 0.6, term: 0 }
    case 'failed':
      return { side: 0.45, term: 260 }
    default:
      return { side: 0.45, term: 190 }
  }
}

/** Reviews with an open pull request wait on teammates, not on this person. */
export const attention = (sessions: Session[]) => ({
  needs: sessions.filter((s) => s.state === 'needs'),
  review: sessions.filter((s) => s.state === 'review' && !s.git.pr),
  failed: sessions.filter((s) => s.state === 'failed'),
})

const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .split('-')
    .filter(Boolean)
    .slice(0, 4)
    .join('-') || 'task'

const timers = new Map<string, number>()

function readHash(sessions: Session[]): View {
  const [, projectId, sessionId] = location.hash.split('/')
  const project = PROJECTS.find((p) => p.id === projectId)
  if (!project) return { projectId: 'parcel', sessionId: 'webhook-retries' }
  if (sessionId === 'new') return { projectId, sessionId: null }
  const session = sessions.find((s) => s.id === sessionId && s.projectId === projectId)
  return { projectId, sessionId: session?.id ?? mostUrgent(sessions, projectId) }
}

function mostUrgent(sessions: Session[], projectId: string) {
  const own = sessions.filter((s) => s.projectId === projectId)
  const { needs, review, failed } = attention(own)
  return (needs[0] ?? review[0] ?? failed[0] ?? own[0])?.id ?? null
}

const initialSessions = makeSessions(Date.now())

export const useStore = create<State>((set, get) => {
  const patch = (id: string, change: (s: Session) => Partial<Session>) =>
    set((state) => ({ sessions: state.sessions.map((s) => (s.id === id ? { ...s, ...change(s) } : s)) }))

  const halt = (id: string) => {
    clearTimeout(timers.get(id))
    timers.delete(id)
  }

  const apply = (id: string, beat: Beat) =>
    patch(id, (s) => {
      const next: Partial<Session> = { when: 'now' }
      let items = s.items
      if (beat.finish) {
        const last = items.findLastIndex((i) => i.type === 'run' && i.status === 'running')
        items = items.map((i, at) => (at === last ? ({ ...i, ...beat.finish } as Item) : i))
      }
      if (beat.item) {
        const body = beat.item.type === 'run' ? { ...beat.item, startedAt: Date.now() } : beat.item
        items = [...items, withId(body, true)]
      }
      next.items = items
      if (beat.file) {
        const file = beat.file
        next.files = s.files.some((f) => f.path === file.path)
          ? s.files.map((f) => (f.path === file.path ? file : f))
          : [...s.files, file]
        next.viewed = s.viewed.filter((p) => p !== file.path)
        next.git = { ...s.git, committed: false, pushed: false }
        next.writing = undefined
      }
      if (beat.writing) next.writing = beat.writing
      if (beat.term) next.term = { ...s.term, lines: [...s.term.lines, ...beat.term] }
      if (beat.state) {
        next.state = beat.state
        next.writing = undefined
        if (beat.state === 'review') next.comments = s.comments.map((c) => (c.status === 'sent' ? { ...c, status: 'addressed' } : c))
      }
      return next
    })

  const play = (id: string, beats: Beat[]) => {
    halt(id)
    const step = (at: number) => {
      const beat = beats[at]
      if (!beat) return timers.delete(id)
      timers.set(
        id,
        window.setTimeout(() => {
          apply(id, beat)
          step(at + 1)
        }, beat.after),
      )
    }
    step(0)
  }

  const say = (id: string, item: Parameters<typeof withId>[0]) => patch(id, (s) => ({ items: [...s.items, withId(item)] }))
  const find = (id: string) => get().sessions.find((s) => s.id === id)!

  const settleApproval = (id: string, decision: 'allowed' | 'denied', always?: boolean) =>
    patch(id, (s) => ({
      items: s.items.map((i) => (i.type === 'approval' && !i.approval.decision ? { ...i, approval: { ...i.approval, decision, always } } : i)),
    }))

  const endRuns = (id: string) =>
    patch(id, (s) => ({
      items: s.items.map((i) => (i.type === 'run' && i.status === 'running' ? { ...i, status: 'failed', out: [...i.out, 'Stopped by you'] } : i)),
    }))

  for (const s of initialSessions) if (s.script) queueMicrotask(() => play(s.id, s.script!))

  return {
    sessions: initialSessions,
    ...readHash(initialSessions),
    theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
    railOpen: innerWidth >= 860,
    sideTab: 'changes',
    narrowPane: 'session',
    layouts: {},
    toast: null,

    open: (projectId, sessionId) => {
      const id = sessionId === undefined ? mostUrgent(get().sessions, projectId) : sessionId
      set({ projectId, sessionId: id, narrowPane: 'session', sideTab: 'changes', ...(innerWidth < 860 && { railOpen: false }) })
    },
    openNext: (want) => {
      const list = attention(get().sessions)[want]
      if (!list.length) return
      const at = list.findIndex((s) => s.id === get().sessionId)
      const next = list[(at + 1) % list.length]
      get().open(next.projectId, next.id)
    },
    setTheme: (theme) => {
      document.documentElement.dataset.theme = theme
      localStorage.setItem('novio-theme', theme)
      set({ theme })
    },
    setRail: (railOpen) => set({ railOpen }),
    setSideTab: (sideTab) => set({ sideTab }),
    setNarrowPane: (narrowPane) => set({ narrowPane }),
    setLayout: (id, layout) =>
      set((state) => ({ layouts: { ...state.layouts, [id]: { ...(state.layouts[id] ?? defaultLayout(find(id))), ...layout } } })),
    notify: (toast) => set({ toast }),

    decide: (id, decision, always) => {
      const session = find(id)
      settleApproval(id, decision, always)
      patch(id, () => ({ state: 'running', when: 'now' }))
      play(id, (decision === 'allowed' ? session.onAllow : session.onDeny) ?? defaultFollowUp)
    },
    send: (id, text, attached) => {
      const session = find(id)
      const drafts = session.comments.filter((c) => c.status === 'draft')
      settleApproval(id, 'denied')
      endRuns(id)
      say(id, { type: 'user', text, comments: drafts.length ? drafts : undefined, attached })
      patch(id, (s) => ({
        state: 'running',
        when: 'now',
        comments: s.comments.map((c) => (c.status === 'draft' ? { ...c, status: 'sent' } : c)),
        followUp: undefined,
      }))
      set((state) => {
        const { [id]: _, ...layouts } = state.layouts
        return { layouts }
      })
      play(id, session.followUp ?? defaultFollowUp)
    },
    stop: (id) => {
      halt(id)
      endRuns(id)
      say(id, { type: 'event', text: `You stopped ${AGENTS[find(id).agent].name}. Send a message to continue.` })
      patch(id, () => ({ state: 'needs', writing: undefined, when: 'now' }))
    },
    retry: (id) => {
      const session = find(id)
      const kept = session.files.length
      say(id, { type: 'event', text: `Retried in the same worktree with ${kept} changed ${kept === 1 ? 'file' : 'files'} kept` })
      patch(id, () => ({ state: 'running', when: 'now' }))
      play(id, session.onRetry ?? defaultFollowUp)
    },
    setAgent: (id, agent, model) => {
      const before = find(id)
      if (before.agent === agent && before.model === model) return
      patch(id, () => ({ agent, model }))
      say(id, {
        type: 'event',
        text: before.agent === agent ? `Switched to ${model}` : `Switched to ${AGENTS[agent].name} with ${model}. It has the full transcript.`,
      })
    },
    setMode: (id, mode) => patch(id, () => ({ mode })),
    startTask: ({ projectId, prompt, agent, model, mode }) => {
      const project = projectById(projectId)
      const title = prompt.trim().split('\n')[0]
      const taken = new Set(get().sessions.map((s) => s.branch))
      const stem = slug(title)
      let branch = stem
      for (let i = 2; taken.has(branch); i++) branch = `${stem}-${i}`
      const id = uid('task-')
      const session: Session = {
        id,
        projectId,
        title,
        branch,
        path: `${project.root}/${branch}`,
        agent,
        model,
        mode,
        state: 'running',
        when: 'now',
        items: [withId({ type: 'user', text: prompt.trim() }), withId({ type: 'event', text: `Created worktree ${branch} from ${project.base}` })],
        files: [],
        term: { title: 'shell', lines: [`$ git worktree add ${project.root}/${branch} -b ${branch} ${project.base}`, `Preparing worktree (new branch '${branch}')`] },
        comments: [],
        viewed: [],
        git: { committed: false, pushed: false },
      }
      set((state) => ({ sessions: [session, ...state.sessions] }))
      get().open(projectId, id)
      play(id, newTaskScript(prompt))
    },
    startServer: (id) =>
      patch(id, (s) => ({
        preview: { port: 5180, filters: false },
        term: { title: 'pnpm dev', lines: [...s.term.lines, '$ pnpm dev', '@parcel/web  VITE v8.4.5  ready in 398 ms', '@parcel/web    Local:   http://localhost:5180/'] },
      })),
    removeWorktree: (id) => {
      const before = get().sessions
      const session = find(id)
      halt(id)
      const sessions = before.filter((s) => s.id !== id)
      set({ sessions })
      get().open(session.projectId)
      get().notify({
        text: `Removed worktree ${session.branch}`,
        undo: () => {
          set((state) => {
            const at = before.findIndex((s) => s.id === id)
            return { sessions: state.sessions.toSpliced(at, 0, session) }
          })
          get().open(session.projectId, id)
        },
      })
    },

    addComment: (id, comment) => patch(id, (s) => ({ comments: [...s.comments, { ...comment, id: uid('c'), status: 'draft' }] })),
    removeComment: (id, commentId) => patch(id, (s) => ({ comments: s.comments.filter((c) => c.id !== commentId) })),
    toggleViewed: (id, path) =>
      patch(id, (s) => ({ viewed: s.viewed.includes(path) ? s.viewed.filter((p) => p !== path) : [...s.viewed, path] })),
    commit: (id) => {
      const files = find(id).files.length
      patch(id, (s) => ({ git: { ...s.git, committed: true, pushed: false } }))
      get().notify({ text: `Committed ${files} ${files === 1 ? 'file' : 'files'}` })
    },
    push: (id) => {
      patch(id, (s) => ({ git: { ...s.git, pushed: true } }))
      get().notify({ text: `Pushed ${find(id).branch}` })
    },
    openPullRequest: (id, draft) => {
      const number = 483 + get().sessions.filter((s) => s.git.pr).length
      patch(id, () => ({ git: { committed: true, pushed: true, pr: { number, draft, checks: 'running' } } }))
      say(id, { type: 'event', text: `Opened ${draft ? 'draft ' : ''}pull request #${number} into main` })
      window.setTimeout(
        () => patch(id, (s) => (s.git.pr ? { git: { ...s.git, pr: { ...s.git.pr, checks: 'passed' } } } : {})),
        6000,
      )
    },
  }
})

useStore.subscribe((s, before) => {
  if (s.sessionId !== before.sessionId || s.projectId !== before.projectId) {
    history.replaceState(null, '', `#/${s.projectId}/${s.sessionId ?? 'new'}`)
  }
})

addEventListener('hashchange', () => useStore.setState(readHash(useStore.getState().sessions)))
