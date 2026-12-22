import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { signIn } from './helpers.js'

const check = async (page, path) => {
  await page.goto(path)
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(900) // let entrances finish, so colours are judged at full strength
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
  expect.soft(violations.map((v) => `${path}: ${v.help} (${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')})`)).toEqual([])
}

test('shop pages pass an accessibility check', async ({ page }) => {
  for (const path of ['/', '/shop', '/product/blueberries', '/recipes', '/recipes/chickpea-tomato-stew', '/help', '/sign-in']) await check(page, path)
})

test('store pages pass an accessibility check', async ({ page }) => {
  await signIn(page, 'admin')
  for (const path of ['/admin', '/admin/orders', '/admin/stock', '/admin/customers']) await check(page, path)
})

test('someone who asked for less motion gets a still page', async ({ browser }) => {
  const page = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage()
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  const still = async () => (await page.locator('canvas').first().screenshot()).toString('base64')
  await page.waitForTimeout(800)
  const first = await still()
  await page.waitForTimeout(500)
  expect(await still()).toBe(first)
})
