import { test, expect } from '@playwright/test'

const faults = new WeakMap()
let tracked = []

function watchFaults(page) {
  const errors = []
  faults.set(page, errors)
  tracked.push(errors)
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`)
  })
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  return errors
}

test.beforeEach(async ({ page }) => {
  tracked = []
  watchFaults(page)
})

test.afterEach(async ({ page }) => {
  expect(faults.get(page)).toEqual([])
  for (const errors of tracked) expect(errors).toEqual([])
})

async function load(page) {
  await page.goto('./')
  await expect(page.locator('#hud')).toBeVisible()
  await expect(page.locator('#world')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  await expect(page.locator('#district')).toHaveText('Flic en Flac')
}

test('desktop: Mauritius world, day/night cycle, atlas, audio, coupe + 4x4 SUV switching, horn, contracts & pause', async ({
  page,
}) => {
  await load(page)
  await expect(page.locator('#mission-name')).toHaveText('West Coast Dispatch')
  await expect(page.locator('#cash')).toHaveText('Rs 0')
  await page.screenshot({ path: 'test-results/island.png' })

  for (let i = 0; i < 4; i++) {
    const prev = await page.locator('#notice').textContent()
    await page.keyboard.press('t')
    await expect(page.locator('#notice')).toBeVisible()
    await expect.poll(async () => await page.locator('#notice').textContent()).not.toBe(prev)
    const current = await page.locator('#notice').textContent()
    if (current?.includes('21:30')) break
  }
  await expect(page.locator('#notice')).toContainText('Starlit Night (21:30)')
  await expect(page.locator('#time')).toHaveText(/^21:3\d$/)
  await page.screenshot({ path: 'test-results/night.png' })

  await page.keyboard.press('t')
  await expect(page.locator('#notice')).toContainText('Morning Lagoon (08:30)')
  await expect(page.locator('#time')).toHaveText(/^08:3\d$/)

  await page.keyboard.press('m')
  await expect(page.locator('#atlas')).toBeVisible()
  await page.screenshot({ path: 'test-results/map.png' })
  await page.keyboard.press('Escape')
  await expect(page.locator('#atlas')).toBeHidden()

  await page.getByLabel('Enable sound').click()
  await expect(page.getByLabel('Mute sound')).toBeVisible()

  await page.keyboard.press('e')
  await expect(page.locator('#dash')).toBeVisible()
  await expect(page.locator('#veh-name')).toHaveText('Moka GT Coupe')
  await page.keyboard.down('w')
  await expect.poll(async () => Number(await page.locator('#speed').textContent())).toBeGreaterThan(12)
  await page.keyboard.up('w')
  await page.screenshot({ path: 'test-results/car.png' })
  await page.keyboard.press('h')
  await page.keyboard.down('Space')
  await expect(page.locator('#speed')).toHaveText('0')
  await page.keyboard.up('Space')
  await page.keyboard.press('e')
  await expect(page.locator('#dash')).toBeHidden()

  await page.keyboard.press('Escape')
  await expect(page.locator('#menu')).toBeVisible()
  await page.locator('#contracts').getByText('Tour de Maurice').click()
  await expect(page.locator('#menu')).toBeHidden()
  await expect(page.locator('#mission-name')).toHaveText('Tour de Maurice')

  await page.keyboard.press('Escape')
  await expect(page.locator('#menu')).toBeVisible()
  await page.getByText('Restart run').click()
  await expect(page.locator('#enter')).toBeVisible()
  await expect(page.locator('#enter-label')).toHaveText('Enter Moka GT Coupe')

  await page.keyboard.down('Shift')
  await page.keyboard.down('s')
  await expect(page.locator('#enter-label')).toHaveText('Enter Chamarel 4x4 SUV')
  await page.keyboard.up('s')
  await page.keyboard.up('Shift')
  await page.keyboard.press('e')
  await expect(page.locator('#dash')).toBeVisible()
  await expect(page.locator('#veh-name')).toHaveText('Chamarel 4x4 SUV')
  await page.screenshot({ path: 'test-results/suv.png' })
  await page.keyboard.press('h')
  await page.keyboard.press('e')
  await expect(page.locator('#dash')).toBeHidden()
})

test('touch: mobile portrait and landscape, joystick walk, recover, drive, horn & atlas', async ({ browser }) => {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  try {
    const touchPage = await ctx.newPage()
    const errors = watchFaults(touchPage)

    await load(touchPage)
    await touchPage.screenshot({ path: 'test-results/mobile.png' })

    const client = await ctx.newCDPSession(touchPage)
    const box = await touchPage.locator('#stick').boundingBox()
    const drag = (type, y) =>
      client.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: y === undefined ? [] : [{ x: box.x + box.width / 2, y }],
      })

    await drag('touchStart', box.y + box.height / 2)
    await drag('touchMove', box.y + box.height)
    await expect(touchPage.locator('#goal')).toHaveText('Return to your vehicle')
    await drag('touchEnd')

    await touchPage.getByLabel('Pause game').tap()
    await expect(touchPage.locator('#menu')).toBeVisible()
    await touchPage.getByText('Recover').tap()
    await expect(touchPage.locator('#door')).toBeVisible()
    await expect(touchPage.locator('#door')).toHaveText('Enter')
    await touchPage.locator('#door').tap()
    await expect(touchPage.locator('#dash')).toBeVisible()
    await expect(touchPage.locator('#horn')).toBeVisible()
    await touchPage.locator('#horn').tap()

    await touchPage.setViewportSize({ width: 844, height: 390 })
    await touchPage.locator('#radar').tap()
    await expect(touchPage.locator('#atlas')).toBeVisible()
    await touchPage.getByText('Return to game').tap()
    await expect(touchPage.locator('#atlas')).toBeHidden()
    await expect(touchPage.locator('#gas')).toHaveText('Gas')

    expect(errors).toEqual([])
  } finally {
    await ctx.close()
  }
})

test('standard controller mapping: Y, triggers, horn, time of day and Start with edge detection', async ({ page }) => {
  await page.addInitScript(() => {
    window.pad = {
      connected: true,
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })),
    }
    Object.defineProperty(navigator, 'getGamepads', { value: () => [window.pad] })
  })
  await load(page)

  const press = (i, value) =>
    page.evaluate(
      ([idx, val]) => {
        window.pad.buttons[idx] = { pressed: Boolean(val), value: val }
      },
      [i, value],
    )

  await press(3, 1)
  await expect(page.locator('#dash')).toBeVisible()
  await expect(page.locator('#veh-name')).toHaveText('Moka GT Coupe')
  await press(3, 0)

  await press(7, 0.8)
  await expect.poll(async () => Number(await page.locator('#speed').textContent())).toBeGreaterThan(6)

  await press(2, 1)
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  await press(2, 0)

  await press(13, 1)
  await expect(page.locator('#notice')).toBeVisible()
  await expect(page.locator('#notice')).toContainText('Time •')
  await press(13, 0)

  await press(9, 1)
  await expect(page.locator('#menu')).toBeVisible()
  await press(9, 0)
})
