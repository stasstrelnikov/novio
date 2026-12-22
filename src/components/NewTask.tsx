import { CircleDot } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { useState } from 'react'
import { projectById } from '../data/catalog'
import type { AgentId, PermissionMode } from '../data/types'
import { useStore } from '../store'
import { AttachMenu, Attachments } from './Composer'
import { AgentMenu, ModeMenu } from './menus'
import { Button } from './ui'

export function NewTask({ projectId, empty }: { projectId: string; empty: boolean }) {
  const project = projectById(projectId)
  const startTask = useStore((s) => s.startTask)
  const [prompt, setPrompt] = useState('')
  const [who, setWho] = useState<{ agent: AgentId; model: string }>({ agent: 'claude', model: 'Opus 5.6' })
  const [mode, setMode] = useState<PermissionMode>('edits')
  const [attached, setAttached] = useState<string[]>([])

  const submit = () => prompt.trim() && startTask({ projectId, prompt, ...who, mode })

  return (
    <main className="new-task">
      <div>
        <h1>{empty ? `No tasks in ${project.name} yet` : `New task in ${project.name}`}</h1>
        <p>
          Describe one change. The agent works on its own branch in its own worktree, starting from <code>{project.base}</code>, so your checkout stays as it is.
        </p>
        <form
          className="composer composer-large"
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <Attachments names={attached} onRemove={(name) => setAttached(attached.filter((n) => n !== name))} />
          <textarea
            autoFocus
            rows={5}
            value={prompt}
            aria-label="What should change?"
            placeholder="What should change, and how will you know it worked?"
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                submit()
              }
            }}
          />
          <div className="composer-bar">
            <AgentMenu {...who} onChange={(agent, model) => setWho({ agent, model })} />
            <ModeMenu mode={mode} onChange={setMode} />
            <DropdownMenu.Root>
              <DropdownMenu.Trigger className="btn btn-quiet">
                <CircleDot size={14} />
                <span>From issue</span>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content className="menu menu-wide" side="bottom" align="start" sideOffset={6} collisionPadding={8}>
                  {project.issues.map((issue) => (
                    <DropdownMenu.Item key={issue.key} className="menu-item" onSelect={() => setPrompt(`${issue.title}\n\nCloses ${issue.key}`)}>
                      <span className="mono dim">{issue.key}</span>
                      {issue.title}
                    </DropdownMenu.Item>
                  ))}
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
            <AttachMenu onAttach={(name) => setAttached((all) => (all.includes(name) ? all : [...all, name]))} />
            <span className="spring" />
            <Button kind="primary" type="submit" disabled={!prompt.trim()}>
              Start task
            </Button>
          </div>
        </form>
      </div>
    </main>
  )
}
