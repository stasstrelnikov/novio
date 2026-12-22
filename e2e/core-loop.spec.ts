import { expect, test, type Page } from '@playwright/test'

const row = (page: Page, title: string) => page.getByRole('navigation').getByRole('button', { name: new RegExp(title) })
const state = (page: Page) => page.locator('.state-chip')

test('allowing a request moves the session to review and lowers the count', async ({ page }) => {
  await page.goto('/#/parcel/webhook-retries')
  await expect(page.getByRole('button', { name: /^2\s*need you/ })).toBeVisible()
  await page.getByRole('button', { name: 'Allow', exact: true }).click()
  await expect(state(page)).toHaveText('Running')
  await expect(page.getByRole('button', { name: /^1\s*needs you/ })).toBeVisible()
  await expect(state(page)).toHaveText('Ready for review', { timeout: 12_000 })
  await expect(page.getByText('You allowed')).toBeVisible()
})

test('deny leaves the migration unapplied', async ({ page }) => {
  await page.goto('/#/parcel/webhook-retries')
  await page.keyboard.press('Control+Backspace')
  await expect(page.getByText('You denied')).toBeVisible()
  await expect(page.getByText('The migration file is written but not applied')).toBeVisible({ timeout: 8_000 })
})

test('a half-typed reply blocks the allow shortcut', async ({ page }) => {
  await page.goto('/#/parcel/webhook-retries')
  await page.getByRole('textbox', { name: 'Message Claude Code' }).fill('Use a separate table')
  await expect(page.getByText('Sending this denies the request above.')).toBeVisible()
  await page.keyboard.press('Control+Enter')
  await expect(page.getByText('You allowed')).toHaveCount(0)
  await expect(page.getByText('You denied')).toBeVisible()
})

test('a line comment goes to the agent, comes back fixed, and ships', async ({ page }) => {
  await page.goto('/#/parcel/saved-filters')
  const line = page.locator('.line', { hasText: 'await db.delete(savedFilters).where(eq(savedFilters.id' })
  await line.hover()
  await line.getByRole('button', { name: 'Comment on line 16' }).click()
  await page.getByRole('textbox', { name: 'Comment on line 16' }).fill('This deletes any user’s filter.')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Send 1 comment to Codex' }).click()
  await expect(state(page)).toHaveText('Running')
  await expect(page.getByRole('button', { name: 'Open pull request' })).toHaveCount(0)
  await expect(state(page)).toHaveText('Ready for review', { timeout: 14_000 })
  await expect(page.locator('.line', { hasText: 'eq(savedFilters.userId, req.user.id)),' })).toBeVisible()

  await page.getByRole('button', { name: 'Open pull request' }).click()
  const form = page.getByRole('dialog')
  await expect(form.getByText('Commits 6 files and pushes saved-filters first.')).toBeVisible()
  await form.getByRole('button', { name: 'Open pull request' }).click()
  await expect(page.getByText(/#\d+ open, checks running/)).toBeVisible()
  await expect(row(page, 'Save filters')).toContainText('PR #')
})

test('comments can be written from the keyboard', async ({ page }) => {
  await page.goto('/#/parcel/saved-filters')
  await page.getByRole('group', { name: /Diff of apps\/api\/src\/routes\/saved-filters\.ts/ }).focus()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('textbox', { name: 'Comment on line 2' })).toBeFocused()
})

test('commit and push run in order', async ({ page }) => {
  await page.goto('/#/parcel/saved-filters')
  const push = page.getByRole('button', { name: 'Push', exact: true })
  await expect(push).toBeDisabled()
  await page.getByRole('button', { name: 'Commit', exact: true }).click()
  await push.click()
  await expect(page.getByRole('button', { name: 'Pushed' })).toBeDisabled()
})

test('a failed session retries in the same worktree', async ({ page }) => {
  await page.goto('/#/parcel/postgres-18')
  await expect(page.getByRole('heading', { name: 'Postgres could not start: port 5432 is in use' })).toBeVisible()
  await page.getByRole('button', { name: 'Retry in this worktree' }).click()
  await expect(page.getByText('Retried in the same worktree with 2 changed files kept')).toBeVisible()
  await expect(state(page)).toHaveText('Ready for review', { timeout: 14_000 })
})

test('an empty project starts its first task', async ({ page }) => {
  await page.goto('/#/storefront')
  await expect(page.getByRole('heading', { name: 'No tasks in storefront yet' })).toBeVisible()
  await page.getByRole('button', { name: 'From issue' }).click()
  await page.getByRole('menuitem', { name: /Add an order lookup page/ }).click()
  await page.getByRole('button', { name: 'Start task' }).click()
  await expect(page.getByText('Created worktree add-an-order-lookup from main')).toBeVisible()
  await expect(state(page)).toHaveText('Ready for review', { timeout: 14_000 })
  await expect(page.locator('.line', { hasText: 'Add an order lookup page for guests' })).toBeVisible()
})

test('switching agent keeps the transcript, and removing a worktree can be undone', async ({ page }) => {
  await page.goto('/#/parcel/saved-filters')
  await page.getByRole('button', { name: /Agent and model: Codex/ }).click()
  await page.getByRole('menuitemradio', { name: 'Opus 5.6' }).click()
  await expect(page.getByText('Switched to Claude Code with Opus 5.6. It has the full transcript.')).toBeVisible()

  await row(page, 'Fix rounding').click()
  await page.getByRole('button', { name: 'Remove worktree' }).click()
  await expect(row(page, 'Fix rounding')).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(row(page, 'Fix rounding')).toBeVisible()
})

test('jumping cycles through sessions that need a decision', async ({ page }) => {
  await page.goto('/#/parcel/webhook-retries')
  await page.keyboard.press('Control+j')
  await expect(page).toHaveURL(/pin-actions/)
  await page.keyboard.press('Control+j')
  await expect(page).toHaveURL(/webhook-retries/)
})
