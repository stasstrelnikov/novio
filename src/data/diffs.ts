import type { FileDiff } from './types'

const file = (path: string, status: FileDiff['status'], patch: string): FileDiff => ({
  path,
  status,
  patch: patch.replace(/^\n/, '').replace(/\n$/, ''),
})

export const webhook = {
  migration: file('packages/db/migrations/0042_webhook_delivery_key.sql', 'A', `
@@ -0,0 +1,7 @@
+ALTER TABLE webhook_deliveries
+  ADD COLUMN idempotency_key text;
+
+-- Existing rows predate the key, so the index skips them.
+CREATE UNIQUE INDEX webhook_deliveries_key_idx
+  ON webhook_deliveries (endpoint_id, idempotency_key)
+  WHERE idempotency_key IS NOT NULL;
`),
  deliver: file('apps/api/src/webhooks/deliver.ts', 'M', `
@@ -14,16 +14,24 @@ export async function deliver(event: WebhookEvent) {
   const endpoint = await getEndpoint(event.endpointId)
   if (!endpoint.enabled) return
 
-  const delivery = await db.insert(deliveries).values({
-    endpointId: endpoint.id,
-    payload: event.payload,
-  })
+  const key = deliveryKey(event)
+  const [delivery] = await db
+    .insert(deliveries)
+    .values({ endpointId: endpoint.id, payload: event.payload, idempotencyKey: key })
+    .onConflictDoNothing()
+    .returning()
+
+  // A concurrent worker already owns this delivery.
+  if (!delivery) return
 
   const response = await fetch(endpoint.url, {
     method: 'POST',
-    headers: signedHeaders(endpoint, event),
+    headers: {
+      ...signedHeaders(endpoint, event),
+      'Idempotency-Key': key,
+    },
     body: JSON.stringify(event.payload),
   })
 
   await recordAttempt(delivery.id, response.status)
 }
`),
  key: file('apps/api/src/webhooks/delivery-key.ts', 'A', `
@@ -0,0 +1,8 @@
+import { createHash } from 'node:crypto'
+import type { WebhookEvent } from './types'
+
+export function deliveryKey(event: WebhookEvent) {
+  return createHash('sha256')
+    .update(\`\${event.endpointId}:\${event.id}\`)
+    .digest('hex')
+}
`),
  test: file('apps/api/src/webhooks/deliver.test.ts', 'M', `
@@ -41,4 +41,13 @@ describe('deliver', () => {
     expect(attempts).toHaveLength(1)
   })
 
+  it('sends once when two workers pick up the same event', async () => {
+    const event = buildEvent()
+
+    await Promise.all([deliver(event), deliver(event)])
+
+    expect(received).toHaveLength(1)
+    expect(received[0].headers['idempotency-key']).toBe(deliveryKey(event))
+  })
+
   it('skips disabled endpoints', async () => {
`),
}

export const filters = {
  hook: file('apps/web/src/orders/use-saved-filters.ts', 'A', `
@@ -0,0 +1,25 @@
+import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
+import { api } from '../api'
+import type { OrderFilter } from './types'
+
+const KEY = ['saved-filters', 'orders']
+
+export function useSavedFilters() {
+  const client = useQueryClient()
+  const { data: filters = [] } = useQuery({
+    queryKey: KEY,
+    queryFn: () => api.get<OrderFilter[]>('/saved-filters?table=orders'),
+  })
+
+  const save = useMutation({
+    mutationFn: (filter: OrderFilter) => api.post('/saved-filters', filter),
+    onSuccess: () => client.invalidateQueries({ queryKey: KEY }),
+  })
+
+  const remove = useMutation({
+    mutationFn: (id: string) => api.delete(\`/saved-filters/\${id}\`),
+    onSuccess: () => client.invalidateQueries({ queryKey: KEY }),
+  })
+
+  return { filters, save, remove }
+}
`),
  table: file('apps/web/src/orders/orders-table.tsx', 'M', `
@@ -1,20 +1,30 @@
 import { useState } from 'react'
 import { DataTable } from '../ui/data-table'
+import { FilterTabs } from './filter-tabs'
 import { useOrders } from './use-orders'
+import type { OrderFilter } from './types'
+import { useSavedFilters } from './use-saved-filters'
 import { columns } from './columns'
 
 export function OrdersTable() {
-  const [status, setStatus] = useState<string>()
-  const orders = useOrders({ status })
+  const [active, setActive] = useState<OrderFilter>()
+  const { filters, save, remove } = useSavedFilters()
+  const orders = useOrders(active?.query ?? {})
 
   return (
     <section>
-      <StatusSelect value={status} onChange={setStatus} />
+      <FilterTabs
+        filters={filters}
+        active={active}
+        onSelect={setActive}
+        onSave={(filter) => save.mutate(filter)}
+        onRemove={(id) => remove.mutate(id)}
+      />
       <DataTable
         columns={columns}
         rows={orders.data ?? []}
         loading={orders.isLoading}
       />
     </section>
   )
 }
`),
  tabs: file('apps/web/src/orders/filter-tabs.tsx', 'A', `
@@ -0,0 +1,24 @@
+import type { OrderFilter } from './types'
+
+interface Props {
+  filters: OrderFilter[]
+  active?: OrderFilter
+  onSelect: (filter?: OrderFilter) => void
+  onSave: (filter: OrderFilter) => void
+  onRemove: (id: string) => void
+}
+
+export function FilterTabs({ filters, active, onSelect }: Props) {
+  return (
+    <div role="tablist" aria-label="Saved filters">
+      <button role="tab" aria-selected={!active} onClick={() => onSelect()}>
+        All orders
+      </button>
+      {filters.map((f) => (
+        <button role="tab" key={f.id} aria-selected={f.id === active?.id} onClick={() => onSelect(f)}>
+          {f.name}
+        </button>
+      ))}
+    </div>
+  )
+}
`),
  route: file('apps/api/src/routes/saved-filters.ts', 'A', `
@@ -0,0 +1,17 @@
+import { and, eq } from 'drizzle-orm'
+import { router } from '../router'
+import { db, savedFilters } from '@parcel/db'
+
+router.get('/saved-filters', async (req) => {
+  return db.select().from(savedFilters).where(
+    and(eq(savedFilters.userId, req.user.id), eq(savedFilters.table, req.query.table)),
+  )
+})
+
+router.post('/saved-filters', async (req) => {
+  return db.insert(savedFilters).values({ ...req.body, userId: req.user.id }).returning()
+})
+
+router.delete('/saved-filters/:id', async (req) => {
+  await db.delete(savedFilters).where(eq(savedFilters.id, req.params.id))
+})
`),
  routeFixed: file('apps/api/src/routes/saved-filters.ts', 'A', `
@@ -0,0 +1,19 @@
+import { and, eq } from 'drizzle-orm'
+import { router } from '../router'
+import { db, savedFilters } from '@parcel/db'
+
+router.get('/saved-filters', async (req) => {
+  return db.select().from(savedFilters).where(
+    and(eq(savedFilters.userId, req.user.id), eq(savedFilters.table, req.query.table)),
+  )
+})
+
+router.post('/saved-filters', async (req) => {
+  return db.insert(savedFilters).values({ ...req.body, userId: req.user.id }).returning()
+})
+
+router.delete('/saved-filters/:id', async (req) => {
+  await db.delete(savedFilters).where(
+    and(eq(savedFilters.id, req.params.id), eq(savedFilters.userId, req.user.id)),
+  )
+})
`),
  select: file('apps/web/src/orders/status-select.tsx', 'D', `
@@ -1,14 +0,0 @@
-const STATUSES = ['draft', 'booked', 'in_transit', 'delivered']
-
-export function StatusSelect({ value, onChange }: Props) {
-  return (
-    <select value={value} onChange={(e) => onChange(e.target.value)}>
-      <option value="">All statuses</option>
-      {STATUSES.map((s) => (
-        <option key={s} value={s}>
-          {s}
-        </option>
-      ))}
-    </select>
-  )
-}
`),
  test: file('apps/api/src/routes/saved-filters.test.ts', 'A', `
@@ -0,0 +1,11 @@
+import { expect, it } from 'vitest'
+import { asUser, seedFilter } from '../test/helpers'
+
+it("does not delete another user's filter", async () => {
+  const filter = await seedFilter({ userId: 'usr_ana' })
+
+  await asUser('usr_ben').delete(\`/saved-filters/\${filter.id}\`)
+
+  const left = await asUser('usr_ana').get('/saved-filters?table=orders')
+  expect(left).toHaveLength(1)
+})
`),
}

export const address = {
  route: file('apps/api/src/routes/addresses.ts', 'A', `
@@ -0,0 +1,10 @@
+import { addressSchema } from '@parcel/schemas'
+import { router } from '../router'
+import { normalize } from '../addresses/normalize'
+
+router.post('/addresses/validate', async (req) => {
+  const parsed = addressSchema.safeParse(req.body)
+  if (!parsed.success) return { ok: false, issues: parsed.error.issues }
+
+  return { ok: true, address: normalize(parsed.data) }
+})
`),
  form: file('apps/web/src/shipping/address-form.tsx', 'M', `
@@ -28,8 +28,6 @@ export function AddressForm({ onSubmit }: Props) {
   async function submit(values: AddressInput) {
-    if (!POSTCODES[values.country]?.test(values.postcode)) {
-      setError('postcode', { message: 'Check the postcode' })
-      return
-    }
+    const result = await api.post('/addresses/validate', values)
+    if (!result.ok) return applyIssues(result.issues, setError)
 
-    onSubmit(values)
+    onSubmit(result.address)
   }
`),
  schema: file('packages/schemas/src/address.ts', 'A', `
@@ -0,0 +1,13 @@
+import { z } from 'zod'
+import { postcodePattern } from './postcodes'
+
+export const addressSchema = z
+  .object({
+    line1: z.string().min(1),
+    city: z.string().min(1),
+    postcode: z.string(),
+    country: z.string().length(2),
+  })
+  .refine((a) => postcodePattern(a.country).test(a.postcode), {
+    path: ['postcode'],
+  })
`),
}

export const rates = {
  cache: file('apps/api/src/rates/cache.ts', 'A', `
@@ -0,0 +1,14 @@
+import { redis } from '../redis'
+
+const TTL_SECONDS = 600
+
+export async function cached<T>(key: string, load: () => Promise<T>) {
+  const hit = await redis.get(key)
+  if (hit) return JSON.parse(hit) as T
+
+  const value = await load()
+  await redis.set(key, JSON.stringify(value), 'EX', TTL_SECONDS)
+  return value
+}
+
+export const rateKey = (q: RateQuery) => \`rates:\${q.from}:\${q.to}:\${q.grams}\`
`),
  quote: file('apps/api/src/rates/quote.ts', 'M', `
@@ -8,7 +8,9 @@ export async function quote(query: RateQuery) {
   const carriers = await enabledCarriers(query.accountId)
 
   const quotes = await Promise.all(
-    carriers.map((carrier) => carrier.rates(query)),
+    carriers.map((carrier) =>
+      cached(\`\${carrier.id}:\${rateKey(query)}\`, () => carrier.rates(query)),
+    ),
   )
 
   return quotes.flat().sort(byPrice)
`),
}

export const deploy = {
  ci: file('.github/workflows/ci.yml', 'M', `
@@ -9,9 +9,9 @@ jobs:
   test:
     runs-on: ubuntu-24.04
     steps:
-      - uses: actions/checkout@v6
-      - uses: pnpm/action-setup@v5
-      - uses: actions/setup-node@v6
+      - uses: actions/checkout@8e8c483 # v6.0.1
+      - uses: pnpm/action-setup@41ff726 # v5.2.0
+      - uses: actions/setup-node@395ad32 # v6.1.0
         with:
           node-version: 24
           cache: pnpm
`),
  deploy: file('.github/workflows/deploy.yml', 'M', `
@@ -14,8 +14,8 @@ jobs:
     permissions:
       id-token: write
-      contents: write
+      contents: read
     steps:
-      - uses: actions/checkout@v6
-      - uses: aws-actions/configure-aws-credentials@v5
+      - uses: actions/checkout@8e8c483 # v6.0.1
+      - uses: aws-actions/configure-aws-credentials@61815dc # v5.1.1
         with:
           role-to-assume: \${{ vars.DEPLOY_ROLE }}
`),
}

export const postgres = {
  compose: file('docker-compose.yml', 'M', `
@@ -2,9 +2,9 @@ services:
   postgres:
-    image: postgres:16-alpine
+    image: postgres:18-alpine
     ports:
       - '5432:5432'
     volumes:
-      - pgdata:/var/lib/postgresql/data
+      - pgdata18:/var/lib/postgresql
 
 volumes:
-  pgdata:
+  pgdata18:
`),
  composeFixed: file('docker-compose.yml', 'M', `
@@ -2,9 +2,9 @@ services:
   postgres:
-    image: postgres:16-alpine
+    image: postgres:18-alpine
     ports:
-      - '5432:5432'
+      - '\${POSTGRES_PORT:-5432}:5432'
     volumes:
-      - pgdata:/var/lib/postgresql/data
+      - pgdata18:/var/lib/postgresql
 
 volumes:
-  pgdata:
+  pgdata18:
`),
  ci: file('.github/workflows/ci.yml', 'M', `
@@ -22,5 +22,5 @@ jobs:
     services:
       postgres:
-        image: postgres:16-alpine
+        image: postgres:18-alpine
         env:
           POSTGRES_PASSWORD: parcel
`),
}

export const refunds = {
  money: file('packages/money/src/round.ts', 'M', `
@@ -1,3 +1,6 @@
-export function toMinor(amount: number) {
-  return Math.floor(amount * 100)
+import { exponent } from './currencies'
+
+export function toMinor(amount: number, currency: string) {
+  const scale = 10 ** exponent(currency)
+  return Math.round((amount + Number.EPSILON) * scale)
 }
`),
  refund: file('apps/api/src/refunds/create.ts', 'M', `
@@ -19,4 +19,4 @@ export async function createRefund(input: RefundInput) {
   const order = await getOrder(input.orderId)
-  const minor = toMinor(input.amount)
+  const minor = toMinor(input.amount, order.currency)
   if (minor > order.refundableMinor) throw new RefundTooLarge(order.id)
 
`),
}

export const zones = {
  lookup: file('internal/zones/lookup.go', 'M', `
@@ -18,9 +18,8 @@ type Table struct {
 
 func (t *Table) Zone(from, to string) (int, error) {
-	for _, row := range t.rows {
-		if strings.HasPrefix(from, row.From) && strings.HasPrefix(to, row.To) {
-			return row.Zone, nil
-		}
+	zone, ok := t.index[key(from[:3], to[:3])]
+	if !ok {
+		return 0, ErrNoZone
 	}
-	return 0, ErrNoZone
+	return zone, nil
 }
`),
  bench: file('internal/zones/lookup_bench_test.go', 'A', `
@@ -0,0 +1,10 @@
+package zones
+
+import "testing"
+
+func BenchmarkZone(b *testing.B) {
+	t := loadFixture(b, "usps-2026.csv")
+	for b.Loop() {
+		_, _ = t.Zone("94107", "10001")
+	}
+}
`),
}

export const fuel = {
  surcharge: file('internal/surcharge/fuel.go', 'M', `
@@ -31,6 +31,9 @@ func (f *Fuel) Refresh(ctx context.Context) error {
 	if err != nil {
 		return fmt.Errorf("fetch fuel index: %w", err)
 	}
+	if index.PublishedAt.Before(f.current.PublishedAt) {
+		return nil
+	}
 	f.current = index
 	return nil
 }
`),
}
