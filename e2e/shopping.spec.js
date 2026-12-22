import { expect, test } from '@playwright/test'
import { buy, signIn, watchForErrors } from './helpers.js'

test('a new customer buys groceries, after one declined card', async ({ page }) => {
  const errors = watchForErrors(page, [402])
  const number = await buy(page, { tryBadCard: true })
  await expect(page.getByText('Visa ending 4242')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Open basket, 0 items/ })).toBeVisible()

  await page.getByRole('link', { name: 'All your orders' }).click()
  await expect(page.getByRole('link', { name: new RegExp(number) }).first()).toBeVisible()
  expect(errors).toEqual([])
})

test('the basket survives a reload, and signing in', async ({ page }) => {
  await page.goto('/product/eggs')
  await page.getByRole('button', { name: 'Add Free-range eggs to basket' }).click()
  await page.getByRole('button', { name: 'Add another Free-range eggs' }).click()
  await page.reload()
  await expect(page.getByRole('button', { name: /^Open basket, 2 items/ })).toBeVisible()
  await signIn(page, 'casey')
  await page.getByRole('button', { name: /^Open basket/ }).click()
  await expect(page.getByRole('dialog', { name: 'Your basket' })).toContainText('Free-range eggs')
})

test('searching, filtering and sorting', async ({ page }) => {
  await page.goto('/shop')
  const search = page.getByRole('combobox', { name: /search/i }).filter({ visible: true })
  await search.fill('cheddar')
  await search.press('Enter')
  await expect(page.getByRole('link', { name: /Aged cheddar/ }).first()).toBeVisible()

  await page.goto('/shop')
  await expect(page.getByText(/47 things/)).toBeVisible()
  await page.getByRole('button', { name: 'On offer' }).click()
  await expect(page.getByText(/47 things/)).toBeHidden()
  await page.getByLabel('Sort by').selectOption({ index: 1 })
  await expect(page).toHaveURL(/offers=1/)
  await page.goBack()
})

test('a recipe goes into the basket, minus what is already in the kitchen', async ({ page }) => {
  await page.goto('/recipes')
  await page.locator('main li a').first().click()
  const buyAll = page.getByRole('button', { name: /^Add \d+ things for/ })
  const before = await buyAll.textContent()
  await page.locator('main aside label').first().click()
  await expect(buyAll).not.toHaveText(before)
  await buyAll.click()
  await expect(page.getByRole('dialog', { name: 'Your basket' }).getByRole('link', { name: 'Check out' })).toBeVisible()
})

test('nothing scrolls sideways', async ({ page }) => {
  for (const path of ['/', '/shop', '/product/navel-oranges', '/recipes', '/recipes/chickpea-tomato-stew', '/help', '/sign-in', '/nowhere']) {
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), path).toBeLessThanOrEqual(0)
  }
})
