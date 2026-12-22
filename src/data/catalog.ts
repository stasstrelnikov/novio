import type { AgentId, Host, PermissionMode, Project } from './types'

export const AGENTS: Record<AgentId, { name: string; version: string; models: string[]; usage: { window: number; week: number; resets: string } }> = {
  claude: { name: 'Claude Code', version: '3.4.1', models: ['Opus 5.6', 'Sonnet 5.6'], usage: { window: 62, week: 38, resets: '18:40' } },
  codex: { name: 'Codex', version: '1.22.0', models: ['GPT-6.3 Astra', 'GPT-6.2 Sol'], usage: { window: 24, week: 51, resets: '17:15' } },
  opencode: { name: 'OpenCode', version: '2.8.3', models: ['Grok 4.7', 'Sonnet 5.6', 'GPT-6.2 Sol'], usage: { window: 9, week: 12, resets: '19:05' } },
  gemini: { name: 'Gemini CLI', version: '1.9.0', models: ['Gemini 4 Neon'], usage: { window: 0, week: 3, resets: '20:00' } },
}

export const AGENT_IDS = Object.keys(AGENTS) as AgentId[]

export const MODES: Record<PermissionMode, { name: string; hint: string }> = {
  plan: { name: 'Plan only', hint: 'Reads and plans. Changes nothing.' },
  ask: { name: 'Ask first', hint: 'Asks before every edit and command.' },
  edits: { name: 'Edit freely', hint: 'Edits files. Asks before commands and protected paths.' },
  full: { name: 'Full access', hint: 'Never asks. Stays inside the worktree.' },
}

export const HOSTS: Host[] = [
  { id: 'local', name: 'This Mac', kind: 'local' },
  { id: 'build-01', name: 'build-01', kind: 'ssh' },
]

export const PROJECTS: Project[] = [
  {
    id: 'parcel',
    name: 'parcel',
    hostId: 'local',
    root: '~/worktrees/parcel',
    base: 'main',
    issues: [
      { key: '#412', title: 'Bulk-print labels from the orders table' },
      { key: '#409', title: 'Tracking page shows UTC instead of local time' },
      { key: '#398', title: 'Drop the unused carrier_accounts table' },
    ],
  },
  {
    id: 'storefront',
    name: 'storefront',
    hostId: 'local',
    root: '~/worktrees/storefront',
    base: 'main',
    issues: [
      { key: '#57', title: 'Cart total flickers when the shipping estimate loads' },
      { key: '#54', title: 'Add an order lookup page for guests' },
      { key: '#49', title: 'Product images shift layout on slow connections' },
    ],
  },
  {
    id: 'rate-engine',
    name: 'rate-engine',
    hostId: 'build-01',
    root: '/srv/worktrees/rate-engine',
    base: 'main',
    issues: [{ key: '#88', title: 'Expose zone tables over gRPC' }],
  },
]

export const projectById = (id: string) => PROJECTS.find((p) => p.id === id)!
export const hostById = (id: string) => HOSTS.find((h) => h.id === id)!
