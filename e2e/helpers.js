import { expect } from '@playwright/test'

export const PASSWORD = 'shopsphere-demo'

export async function signIn(page, who) {
  await page.goto('/sign-in')
  await page.getByLabel('Email').fill(`${who}@shopsphere.example`)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.locator('form').getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(who === 'admin' ? /\/admin$/ : /\/account$/)
}

/** Fails the test on any script error, or any failed request it was not told to expect. */
export function watchForErrors(page, allowed = []) {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', (r) => { if (r.status() >= 400 && !allowed.includes(r.status())) errors.push(`${r.status()} ${r.url()}`) })
  return errors
}

/** Fills a basket and buys it as a brand new customer. Returns the order number. */
export async function buy(page, { aisle = 'fruit', things = ['Navel oranges', 'Blueberries'], name = 'Robin Vale', tryBadCard = false } = {}) {
  await page.goto(`/shop/${aisle}`)
  for (const thing of things) await page.getByRole('button', { name: `Add ${thing} to basket` }).click()
  await page.getByRole('button', { name: /^Open basket/ }).click()
  await page.getByRole('link', { name: 'Check out' }).click()

  await page.getByLabel('Your name').fill(name)
  await page.getByLabel('Email').fill(`${name.toLowerCase().replaceAll(' ', '.')}.${Date.now()}@example.com`)
  await page.getByLabel('Password').fill('long enough 1')
  await page.locator('form button[type=submit]').click()

  await page.getByLabel('Street address').fill('18 Maple Street')
  await page.getByLabel('City').fill('Brooklyn')
  await page.getByLabel('State').fill('ny')
  await page.getByLabel('ZIP code').fill('11201')
  await page.getByRole('button', { name: 'Choose a time' }).click()
  await page.getByRole('radiogroup', { name: 'Time' }).getByRole('radio', { disabled: false }).first().click()
  await page.getByRole('button', { name: 'Go to payment' }).click()

  if (tryBadCard) {
    await page.getByRole('button', { name: /is declined/ }).click()
    await page.getByRole('button', { name: /^Pay/ }).click()
    await expect(page.getByRole('alert')).toContainText(/declined/i)
  }
  await page.getByRole('button', { name: /goes through/ }).click()
  await page.getByRole('button', { name: /^Pay/ }).click()
  await expect(page.getByRole('heading', { name: 'Got it, thank you' })).toBeVisible({ timeout: 15_000 })
  return page.url().match(/orders\/(SS-\w+)/)[1]
}
