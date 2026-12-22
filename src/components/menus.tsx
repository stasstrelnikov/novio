import { Check, ChevronDown } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import type { ReactNode } from 'react'
import { AGENT_IDS, AGENTS, MODES } from '../data/catalog'
import type { AgentId, PermissionMode } from '../data/types'

function Trigger({ label, children }: { label: string; children: ReactNode }) {
  return (
    <DropdownMenu.Trigger className="btn btn-quiet pick" aria-label={label}>
      <span>{children}</span>
      <ChevronDown size={13} />
    </DropdownMenu.Trigger>
  )
}

const Tick = () => (
  <DropdownMenu.ItemIndicator className="menu-tick">
    <Check size={14} />
  </DropdownMenu.ItemIndicator>
)

export function AgentMenu({ agent, model, onChange }: { agent: AgentId; model: string; onChange: (agent: AgentId, model: string) => void }) {
  return (
    <DropdownMenu.Root>
      <Trigger label={`Agent and model: ${AGENTS[agent].name}, ${model}`}>
        {AGENTS[agent].name} <span className="dim">{model}</span>
      </Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="menu" side="top" align="start" sideOffset={6} collisionPadding={8}>
          <DropdownMenu.RadioGroup
            value={`${agent}|${model}`}
            onValueChange={(value) => {
              const [nextAgent, nextModel] = value.split('|')
              onChange(nextAgent as AgentId, nextModel)
            }}
          >
            {AGENT_IDS.map((id) => (
              <DropdownMenu.Group key={id}>
                <DropdownMenu.Label className="menu-label">
                  {AGENTS[id].name}
                  <span>{AGENTS[id].version}</span>
                </DropdownMenu.Label>
                {AGENTS[id].models.map((m) => (
                  <DropdownMenu.RadioItem key={m} value={`${id}|${m}`} className="menu-item">
                    <Tick />
                    {m}
                  </DropdownMenu.RadioItem>
                ))}
              </DropdownMenu.Group>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}

export function ModeMenu({ mode, onChange }: { mode: PermissionMode; onChange: (mode: PermissionMode) => void }) {
  return (
    <DropdownMenu.Root>
      <Trigger label={`Permissions: ${MODES[mode].name}`}>{MODES[mode].name}</Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="menu" side="top" align="start" sideOffset={6} collisionPadding={8}>
          <DropdownMenu.RadioGroup value={mode} onValueChange={(value) => onChange(value as PermissionMode)}>
            {(Object.keys(MODES) as PermissionMode[]).map((id) => (
              <DropdownMenu.RadioItem key={id} value={id} className="menu-item menu-item-tall">
                <Tick />
                {MODES[id].name}
                <span>{MODES[id].hint}</span>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
