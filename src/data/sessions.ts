import { address, deploy, filters, fuel, postgres, rates, refunds, webhook, zones } from './diffs'
import type { Beat, Item, ItemBody, Session } from './types'

let n = 0
export const uid = (prefix = 'i') => `${prefix}${++n}`
export const withId = (body: ItemBody, live = false): Item => ({ ...body, id: uid(), live })

const items = (...bodies: ItemBody[]) => bodies.map((b) => withId(b))
const user = (text: string): ItemBody => ({ type: 'user', text })
const say = (text: string): ItemBody => ({ type: 'say', text })
const event = (text: string): ItemBody => ({ type: 'event', text })
const read = (target: string, meta?: string): ItemBody => ({ type: 'step', verb: 'Read', target, meta })
const edited = (target: string, meta?: string): ItemBody => ({ type: 'step', verb: 'Edited', target, meta })
const created = (target: string, meta?: string): ItemBody => ({ type: 'step', verb: 'Created', target, meta })
const searched = (target: string, meta?: string): ItemBody => ({ type: 'step', verb: 'Searched', target, meta })
const ran = (cmd: string, secs: number, out: string[], status: 'ok' | 'failed' = 'ok'): ItemBody => ({ type: 'run', cmd, secs, out, status })
const running = (cmd: string, startedAt?: number, out: string[] = []): ItemBody => ({ type: 'run', cmd, status: 'running', startedAt, out })

const vitest = (dir: string, files: string[], total: number, ms: number) => [
  `> vitest run ${dir}`,
  '',
  ` RUN  v5.1.2 ${dir}`,
  '',
  ...files.map((f) => ` ✓ ${f}`),
  '',
  ` Test Files  ${files.length} passed (${files.length})`,
  `      Tests  ${total} passed (${total})`,
  `   Duration  ${ms}ms`,
]

const devServer = (port: number, extra: string[] = []) => [
  '$ pnpm dev',
  '@parcel/api  listening on :' + (port + 1000),
  `@parcel/web  VITE v8.4.5  ready in 412 ms`,
  `@parcel/web    Local:   http://localhost:${port}/`,
  ...extra,
]

const blank = { comments: [], viewed: [], git: { committed: false, pushed: false } }

const webhookDone: Beat[] = [
  { after: 500, item: running('pnpm --filter @parcel/db migrate') },
  {
    after: 1900,
    finish: {
      status: 'ok',
      secs: 1.9,
      out: ['> drizzle-kit migrate', '', 'Reading migrations from packages/db/migrations', 'Applying 0042_webhook_delivery_key.sql', 'ALTER TABLE', 'CREATE INDEX', '1 migration applied to parcel_webhook_retries'],
    },
    term: ['$ pnpm --filter @parcel/db migrate', 'Applying 0042_webhook_delivery_key.sql', '1 migration applied to parcel_webhook_retries'],
  },
  { after: 900, item: running('pnpm test webhooks') },
  {
    after: 2600,
    finish: { status: 'ok', secs: 4.2, out: vitest('apps/api', ['src/webhooks/sign.test.ts (6 tests)', 'src/webhooks/retry.test.ts (9 tests)', 'src/webhooks/deliver.test.ts (5 tests)'], 20, 4212) },
    term: ['$ pnpm test webhooks', ' Test Files  3 passed (3)', '      Tests  20 passed (20)'],
  },
  {
    after: 1000,
    item: say('The migration is applied and the new test passes: two workers racing on the same event now send it once. Existing rows keep a null key, so nothing is backfilled.'),
    state: 'review',
  },
]

export const makeSessions = (now: number): Session[] => [
  {
    ...blank,
    id: 'webhook-retries',
    projectId: 'parcel',
    title: 'Retry webhooks without sending duplicates',
    branch: 'webhook-retries',
    path: '~/worktrees/parcel/webhook-retries',
    agent: 'claude',
    model: 'Opus 5.6',
    mode: 'edits',
    state: 'needs',
    when: '2m',
    items: items(
      user('Customers see the same webhook twice when a retry overlaps with a slow first attempt. Make delivery idempotent. Keep the current retry schedule.'),
      read('apps/api/src/webhooks/deliver.ts', '38 lines'),
      read('apps/api/src/webhooks/retry.ts', '71 lines'),
      searched('webhook_deliveries', '9 matches in 5 files'),
      say('Both the first attempt and the retry insert their own row in `webhook_deliveries`, so nothing stops two workers from sending the same event. I’ll derive a key from the endpoint and event, put a unique index on it, and let the second insert lose.'),
      created('packages/db/migrations/0042_webhook_delivery_key.sql', '+7'),
      created('apps/api/src/webhooks/delivery-key.ts', '+8'),
      edited('apps/api/src/webhooks/deliver.ts', '+13 −5'),
      ran('pnpm typecheck', 6.8, ['> turbo run typecheck', '', '@parcel/db:typecheck: cache hit', '@parcel/schemas:typecheck: cache hit', '@parcel/web:typecheck: cache hit', '@parcel/api:typecheck: > tsc --noEmit', '', ' Tasks:    4 successful, 4 total', 'Cached:    3 cached, 4 total', '  Time:    6.8s']),
      edited('apps/api/src/webhooks/deliver.test.ts', '+9'),
      {
        type: 'approval',
        approval: {
          kind: 'command',
          title: 'Run a database migration?',
          command: 'pnpm --filter @parcel/db migrate',
          reason: 'The new test needs the unique index. This changes the worktree’s own database, parcel_webhook_retries.',
          rule: 'Edit freely asks before commands.',
          scope: 'pnpm --filter @parcel/db',
        },
      },
    ),
    files: [webhook.migration, webhook.key, webhook.deliver, webhook.test],
    term: { title: 'pnpm dev', lines: devServer(5174, ['@parcel/api  POST /webhooks/test 202 in 14ms', '@parcel/api  deliver evt_8Qk2 -> 200 in 212ms', '@parcel/api  restarted: deliver.ts changed', '@parcel/api  error: column "idempotency_key" does not exist', '@parcel/api  waiting for changes']) },
    preview: { port: 5174, filters: false },
    onAllow: webhookDone,
    onDeny: [
      { after: 900, item: say('Understood, I won’t run it. The migration file is written but not applied, so `deliver.test.ts` will fail until you run it. Everything else type-checks.'), state: 'review' },
    ],
  },
  {
    ...blank,
    id: 'saved-filters',
    projectId: 'parcel',
    title: 'Save filters on the orders table',
    branch: 'saved-filters',
    path: '~/worktrees/parcel/saved-filters',
    agent: 'codex',
    model: 'GPT-6.2 Sol',
    mode: 'edits',
    state: 'review',
    when: '11m',
    items: items(
      user('Support re-enters the same order filters every morning. Let people save a filter and switch between saved ones as tabs above the table.'),
      read('apps/web/src/orders/orders-table.tsx', '24 lines'),
      read('apps/web/src/orders/status-select.tsx', '14 lines'),
      searched('savedFilters', '1 match in packages/db/src/schema.ts'),
      say('The schema already has a `saved_filters` table that nothing uses. I’ll add routes for it, a hook on the web side, and replace the status select with tabs.'),
      created('apps/api/src/routes/saved-filters.ts', '+17'),
      created('apps/web/src/orders/use-saved-filters.ts', '+25'),
      created('apps/web/src/orders/filter-tabs.tsx', '+24'),
      edited('apps/web/src/orders/orders-table.tsx', '+13 −3'),
      { type: 'step', verb: 'Deleted', target: 'apps/web/src/orders/status-select.tsx', meta: '−14' },
      { type: 'approval', approval: { kind: 'command', title: 'Run the web tests?', command: 'pnpm --filter @parcel/web test', reason: '', rule: '', scope: '', decision: 'allowed' } },
      ran('pnpm --filter @parcel/web test', 9.4, vitest('apps/web', ['src/orders/use-orders.test.ts (8 tests)', 'src/orders/orders-table.test.tsx (11 tests)', 'src/shipping/address-form.test.tsx (14 tests)'], 33, 9418)),
      say('Saved filters work end to end. “All orders” is always the first tab, and each saved filter gets its own. I removed `StatusSelect` because the tabs replace it and nothing else imported it.'),
    ),
    files: [filters.route, filters.hook, filters.tabs, filters.table, filters.select],
    viewed: ['apps/web/src/orders/status-select.tsx'],
    term: { title: 'pnpm dev', lines: devServer(5175, ['@parcel/api  GET /saved-filters?table=orders 200 in 6ms', '@parcel/api  GET /orders?status=in_transit 200 in 31ms', '@parcel/web  hmr update /src/orders/filter-tabs.tsx']) },
    preview: { port: 5175, filters: true },
    followUp: [
      { after: 1000, item: read('apps/api/src/routes/saved-filters.ts', '17 lines') },
      { after: 1500, item: edited('apps/api/src/routes/saved-filters.ts', '+3 −1'), file: filters.routeFixed },
      { after: 1300, item: created('apps/api/src/routes/saved-filters.test.ts', '+11'), file: filters.test },
      { after: 800, item: running('pnpm test saved-filters') },
      {
        after: 2100,
        finish: { status: 'ok', secs: 2.6, out: vitest('apps/api', ['src/routes/saved-filters.test.ts (1 test)'], 1, 2604) },
        term: ['$ pnpm test saved-filters', '      Tests  1 passed (1)'],
      },
      { after: 900, item: say('Delete now matches on the signed-in user as well as the filter id. I added a test that tries to delete someone else’s filter and checks it is still there.'), state: 'review' },
    ],
  },
  {
    ...blank,
    id: 'address-validation',
    projectId: 'parcel',
    title: 'Move address validation to the server',
    branch: 'address-validation',
    path: '~/worktrees/parcel/address-validation',
    agent: 'claude',
    model: 'Sonnet 5.6',
    mode: 'edits',
    state: 'running',
    when: 'now',
    items: items(
      user('Address checks live in the web form, so API customers can book labels to addresses that don’t exist. Move validation behind an endpoint and have the form call it.'),
      read('apps/web/src/shipping/address-form.tsx', '96 lines'),
      read('apps/web/src/shipping/postcodes.ts', '212 lines'),
      searched('POSTCODES', '3 matches in 2 files'),
      say('The postcode patterns are the only shared piece. I’ll move them to `@parcel/schemas`, validate in a new route, and return field-level issues the form can show in place.'),
      created('packages/schemas/src/address.ts', '+13'),
    ),
    files: [address.schema],
    writing: 'apps/api/src/routes/addresses.ts',
    term: { title: 'pnpm dev', lines: devServer(5176, ['@parcel/schemas  build complete in 88ms']) },
    preview: { port: 5176, filters: false },
    script: [
      { after: 5000, item: created('apps/api/src/routes/addresses.ts', '+10'), file: address.route, term: ['@parcel/api  restarted: addresses.ts added'] },
      { after: 5000, item: running('curl -s localhost:6176/addresses/validate -d @fixtures/bad-postcode.json') },
      { after: 2200, finish: { status: 'ok', secs: 0.3, out: ['{', '  "ok": false,', '  "issues": [{ "path": ["postcode"], "message": "Invalid input" }]', '}'] }, term: ['@parcel/api  POST /addresses/validate 200 in 9ms'] },
      { after: 4500, item: say('The endpoint reports the failing field by path. The form already keys its errors by field name, so it can map these directly and drop its own check.'), writing: 'apps/web/src/shipping/address-form.tsx' },
      { after: 7000, item: edited('apps/web/src/shipping/address-form.tsx', '+3 −5'), file: address.form, term: ['@parcel/web  hmr update /src/shipping/address-form.tsx'] },
      { after: 4500, item: running('pnpm test address') },
      { after: 6500, finish: { status: 'ok', secs: 6.4, out: vitest('.', ['packages/schemas/src/address.test.ts (12 tests)', 'apps/web/src/shipping/address-form.test.tsx (14 tests)'], 26, 6420) }, term: ['$ pnpm test address', '      Tests  26 passed (26)'] },
      {
        after: 5000,
        state: 'needs',
        item: {
          type: 'approval',
          approval: {
            kind: 'command',
            title: 'Delete the old postcode file?',
            command: 'git rm apps/web/src/shipping/postcodes.ts',
            reason: 'Nothing imports it now that the patterns live in @parcel/schemas.',
            rule: 'Edit freely asks before commands.',
            scope: 'git rm',
          },
        },
      },
    ],
    onAllow: [
      { after: 500, item: running('git rm apps/web/src/shipping/postcodes.ts') },
      { after: 700, finish: { status: 'ok', secs: 0.1, out: ["rm 'apps/web/src/shipping/postcodes.ts'"] } },
      { after: 1100, item: say('Done. The API and the form now share one definition of a valid address.'), state: 'review' },
    ],
    onDeny: [{ after: 900, item: say('I’ll leave `postcodes.ts` in place. It is unused, and the rest of the change is ready to review.'), state: 'review' }],
  },
  {
    ...blank,
    id: 'pin-actions',
    projectId: 'parcel',
    title: 'Pin GitHub Actions to commit SHAs',
    branch: 'pin-actions',
    path: '~/worktrees/parcel/pin-actions',
    agent: 'opencode',
    model: 'Grok 4.7',
    mode: 'edits',
    state: 'needs',
    when: '6m',
    items: items(
      user('Pin every third-party action to a full commit SHA and keep the version in a comment. Tighten job permissions where it’s safe.'),
      searched('uses:', '11 matches in 2 files'),
      say('Two workflows use actions by tag. `ci.yml` is straightforward. `deploy.yml` also grants `contents: write`, and no step in it pushes.'),
      edited('.github/workflows/ci.yml', '+3 −3'),
      {
        type: 'approval',
        approval: {
          kind: 'edit',
          title: 'Edit the deploy workflow?',
          reason: 'Pins two actions and drops contents: write to read. Nothing in this workflow pushes to the repository.',
          rule: '.github/workflows/deploy.yml is a protected path.',
          scope: '.github/workflows/',
          file: deploy.deploy,
        },
      },
    ),
    files: [deploy.ci],
    term: { title: 'shell', lines: ['$ gh api repos/actions/checkout/git/ref/tags/v6.0.1 --jq .object.sha', '8e8c483', '$ gh api repos/pnpm/action-setup/git/ref/tags/v5.2.0 --jq .object.sha', '41ff726'] },
    onAllow: [
      { after: 600, item: edited('.github/workflows/deploy.yml', '+3 −3'), file: deploy.deploy },
      { after: 700, item: running('actionlint') },
      { after: 1300, finish: { status: 'ok', secs: 0.4, out: ['.github/workflows/ci.yml: no problems', '.github/workflows/deploy.yml: no problems'] }, term: ['$ actionlint', '2 files checked, no problems'] },
      { after: 900, item: say('Both workflows are pinned and pass `actionlint`.'), state: 'review' },
    ],
    onDeny: [{ after: 900, item: say('I left `deploy.yml` alone. Only the `ci.yml` change is in this worktree.'), state: 'review' }],
  },
  {
    ...blank,
    id: 'cache-rates',
    projectId: 'parcel',
    title: 'Cache carrier rates for ten minutes',
    branch: 'cache-carrier-rates',
    path: '~/worktrees/parcel/cache-carrier-rates',
    agent: 'gemini',
    model: 'Gemini 4 Neon',
    mode: 'full',
    state: 'running',
    when: 'now',
    items: items(
      user('Rate quotes take about two seconds because we call every carrier each time. Cache per carrier for ten minutes, then load test it.'),
      read('apps/api/src/rates/quote.ts', '19 lines'),
      created('apps/api/src/rates/cache.ts', '+14'),
      edited('apps/api/src/rates/quote.ts', '+3 −1'),
      ran('pnpm test rates', 3.1, vitest('apps/api', ['src/rates/quote.test.ts (7 tests)', 'src/rates/cache.test.ts (4 tests)'], 11, 3106)),
      say('Tests pass. The load test runs for thirty minutes so entries expire at least twice.'),
      running('k6 run load/rates.js --duration 30m', now - 412_000, ['     scenarios: 1 scenario, 50 max VUs', '     p(95)=48ms   hit rate=97.8%', '     running, 50 VUs, 61204 complete iterations']),
    ),
    files: [rates.cache, rates.quote],
    term: { title: 'k6', lines: ['$ k6 run load/rates.js --duration 30m', '     execution: local', '     scenarios: 1 scenario, 50 max VUs', '     http_req_duration  p(50)=11ms p(95)=48ms', '     cache_hits         97.8%', '     running, 50 VUs, 61204 complete iterations'] },
  },
  {
    ...blank,
    id: 'postgres-18',
    projectId: 'parcel',
    title: 'Upgrade Postgres from 16 to 18',
    branch: 'postgres-18',
    path: '~/worktrees/parcel/postgres-18',
    agent: 'codex',
    model: 'GPT-6.3 Astra',
    mode: 'full',
    state: 'failed',
    when: '24m',
    items: items(
      user('Move local dev and CI to Postgres 18. Run the full suite against it and list anything that behaves differently.'),
      read('docker-compose.yml', '14 lines'),
      searched('postgres:16', '2 matches in 2 files'),
      edited('docker-compose.yml', '+3 −3'),
      edited('.github/workflows/ci.yml', '+1 −1'),
      say('Postgres 18 images keep data in a versioned directory, so I moved the volume mount up one level and gave it a new name. Your 16 data stays in `pgdata`.'),
      {
        type: 'error',
        title: 'Postgres could not start: port 5432 is in use',
        detail: 'Codex tried three times and stopped. Another worktree, webhook-retries, is already using the port. Both edits are kept.',
        cmd: 'docker compose up -d --wait postgres',
        exit: 'exit 1',
        out: [' Network postgres-18_default  Created', ' Volume "postgres-18_pgdata18"  Created', ' Container postgres-18-postgres-1  Starting', 'Error response from daemon: failed to set up container networking:', 'Bind for 0.0.0.0:5432 failed: port is already allocated'],
      },
    ),
    files: [postgres.compose, postgres.ci],
    term: { title: 'docker compose', lines: ['$ docker compose up -d --wait postgres', ' Network postgres-18_default  Created', ' Volume "postgres-18_pgdata18"  Created', ' Container postgres-18-postgres-1  Starting', 'Error response from daemon: failed to set up container networking:', 'Bind for 0.0.0.0:5432 failed: port is already allocated', '$ lsof -i :5432 -sTCP:LISTEN', 'com.docke 4127 webhook-retries-postgres-1  TCP *:5432 (LISTEN)'] },
    onRetry: [
      { after: 1100, item: edited('docker-compose.yml', '+1 −1'), file: postgres.composeFixed },
      { after: 700, item: running('POSTGRES_PORT=5433 docker compose up -d --wait postgres') },
      { after: 2400, finish: { status: 'ok', secs: 3.8, out: [' Container postgres-18-postgres-1  Starting', ' Container postgres-18-postgres-1  Healthy'] }, term: ['$ POSTGRES_PORT=5433 docker compose up -d --wait postgres', ' Container postgres-18-postgres-1  Healthy'] },
      { after: 700, item: running('pnpm test') },
      { after: 3200, finish: { status: 'ok', secs: 48.2, out: vitest('.', ['apps/api (212 tests)', 'packages/db (64 tests)', 'packages/schemas (31 tests)'], 307, 48213) }, term: ['$ pnpm test', '      Tests  307 passed (307)'] },
      { after: 900, item: say('Postgres 18 is running on 5433 and the full suite passes. The port now comes from `POSTGRES_PORT`, so worktrees can run side by side. I found no behavior differences.'), state: 'review' },
    ],
  },
  {
    ...blank,
    id: 'refund-rounding',
    projectId: 'parcel',
    title: 'Fix rounding on partial refunds',
    branch: 'refund-rounding',
    path: '~/worktrees/parcel/refund-rounding',
    agent: 'claude',
    model: 'Opus 5.6',
    mode: 'edits',
    state: 'merged',
    when: '3h',
    items: items(
      user('A refund of 19.99 comes out as 19.98. Find it, fix it, and check currencies without two decimals.'),
      read('packages/money/src/round.ts', '3 lines'),
      say('`toMinor` floors after multiplying, and 19.99 × 100 is 1998.9999… in floating point. It also assumes two decimals, which is wrong for yen.'),
      edited('packages/money/src/round.ts', '+5 −2'),
      edited('apps/api/src/refunds/create.ts', '+1 −1'),
      ran('pnpm test money refunds', 2.2, vitest('.', ['packages/money/src/round.test.ts (18 tests)', 'apps/api/src/refunds/create.test.ts (9 tests)'], 27, 2214)),
      say('Refunds now round to the nearest minor unit using each currency’s own exponent.'),
      event('Pull request #478 merged into main'),
    ),
    files: [refunds.money, refunds.refund],
    git: { committed: true, pushed: true, pr: { number: 478, draft: false, checks: 'passed' } },
    mergedAs: '7be20c4',
    term: { title: 'shell', lines: ['$ git push -u origin refund-rounding', ' * [new branch]      refund-rounding -> refund-rounding'] },
  },
  {
    ...blank,
    id: 'zone-index',
    projectId: 'rate-engine',
    title: 'Index zone lookups by postcode prefix',
    branch: 'zone-index',
    path: '/srv/worktrees/rate-engine/zone-index',
    agent: 'codex',
    model: 'GPT-6.3 Astra',
    mode: 'full',
    state: 'review',
    when: '38m',
    items: items(
      user('Zone lookup scans the whole table on every quote. Make it constant time and prove it with a benchmark.'),
      read('internal/zones/lookup.go', '64 lines'),
      edited('internal/zones/lookup.go', '+4 −5'),
      created('internal/zones/lookup_bench_test.go', '+10'),
      ran('go test ./internal/zones -bench Zone', 5.6, ['goos: linux', 'goarch: amd64', 'pkg: rate-engine/internal/zones', 'BenchmarkZone-32    41204817    28.9 ns/op    0 B/op    0 allocs/op', 'PASS', 'ok   rate-engine/internal/zones  5.612s']),
      say('Lookups now use a map keyed by the first three characters of each postcode. The benchmark shows 28.9 ns per lookup with no allocations.'),
    ),
    files: [zones.lookup, zones.bench],
    term: { title: 'build-01', lines: ['$ go test ./internal/zones -bench Zone', 'BenchmarkZone-32    41204817    28.9 ns/op    0 B/op    0 allocs/op', 'PASS'] },
  },
  {
    ...blank,
    id: 'fuel-refresh',
    projectId: 'rate-engine',
    title: 'Ignore stale fuel index updates',
    branch: 'fuel-refresh',
    path: '/srv/worktrees/rate-engine/fuel-refresh',
    agent: 'claude',
    model: 'Sonnet 5.6',
    mode: 'full',
    state: 'running',
    when: 'now',
    items: items(
      user('The fuel surcharge sometimes goes backwards when the index feed replays old data. Ignore anything older than what we have.'),
      read('internal/surcharge/fuel.go', '58 lines'),
      edited('internal/surcharge/fuel.go', '+3'),
      say('Older index entries are now dropped before they replace the current one. I’m running the race detector over the package, since refresh runs on its own goroutine.'),
      running('go test -race -count=200 ./internal/surcharge', now - 96_000),
    ),
    files: [fuel.surcharge],
    term: { title: 'build-01', lines: ['$ go test -race -count=200 ./internal/surcharge'] },
  },
]

/** A new task runs this until its first plan is ready to review. */
export const newTaskScript = (prompt: string): Beat[] => {
  const lines = prompt.trim().split('\n')
  const body = ['# Plan', '', ...lines, '', '## Steps', '', '1. Reproduce the current behavior in a test.', '2. Make the smallest change that passes it.', '3. Check the result in the preview.']
  return [
    { after: 1100, item: read('README.md', '42 lines') },
    { after: 1200, item: read('package.json', '58 lines') },
    { after: 1500, item: say('I’ve read the project layout. I’ll write the plan down first so you can correct it before I touch any code.') },
    {
      after: 2600,
      item: created('docs/plan.md', `+${body.length}`),
      file: { path: 'docs/plan.md', status: 'A', patch: [`@@ -0,0 +1,${body.length} @@`, ...body.map((l) => '+' + l)].join('\n') },
    },
    { after: 1200, item: say('The plan is in `docs/plan.md`. Comment on any line to change it, or tell me to go ahead.'), state: 'review' },
  ]
}

export const defaultFollowUp: Beat[] = [
  { after: 1100, item: { type: 'step', verb: 'Planned', target: 'Checked the message against the current diff' } },
  { after: 1500, item: say('I read that against the current diff and left the files as they are. Comment on the exact line if you want it changed.'), state: 'review' },
]
