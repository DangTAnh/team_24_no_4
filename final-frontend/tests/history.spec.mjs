import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright'

const url = process.env.TEST_BASE_URL || 'http://127.0.0.1:5173'
const admin = process.env.TEST_ADMIN_LOGIN
const reader = process.env.TEST_READER_LOGIN
const password = process.env.TEST_PASSWORD
assert.ok(admin && reader && password, 'Set TEST_ADMIN_LOGIN, TEST_READER_LOGIN and TEST_PASSWORD for a test database.')
const output = process.env.TEST_OUTPUT_DIR
if (output) fs.mkdirSync(output, { recursive: true })
const launch = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
  ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
  : {}
const browser = await chromium.launch(launch)
const results = []
const runtimeErrors = []

async function newContext() {
  const context = await browser.newContext({ baseURL: url })
  context.setDefaultTimeout(8000)
  return context
}
async function page(context) {
  const item = await context.newPage()
  item.on('pageerror', error => runtimeErrors.push(error.message))
  await item.goto('/')
  return item
}
async function login(item, name) {
  await item.locator('[name=login]').fill(name)
  await item.locator('[name=password]').fill(password)
  await item.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await item.locator('.topbar').waitFor()
}
async function logout(item) {
  await item.locator('.topbar summary').click()
  await item.getByRole('button', { name: 'Đăng xuất', exact: true }).click()
  await item.locator('form.login').waitFor()
}
async function settle(item) {
  await item.waitForLoadState('networkidle')
  await item.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
}
async function history(item) {
  await item.getByRole('button', { name: 'Lịch sử mượn', exact: true }).click()
  await item.locator('.no13-scope tbody tr').first().waitFor()
}
async function search(item) {
  await item.locator('.no13-scope button[type=submit]').click()
  await settle(item)
}
async function home(item) {
  await item.getByRole('navigation', { name: 'Chức năng thư viện', exact: true }).waitFor()
  assert.ok(!item.url().includes('lich-su-muon'))
}
async function test(name, run) {
  const context = await newContext()
  try {
    await run(context)
    results.push({ test: name, status: 'PASS' })
  } catch (error) {
    results.push({ test: name, status: 'FAIL', error: error.message })
    if (output && context.pages()[0]) {
      await context.pages()[0].screenshot({ path: path.join(output, `failure-${results.length}.png`), fullPage: true })
    }
  } finally {
    await context.close()
  }
}

try {
  await test('Login validation 422 and wrong password 401 remain on login', async context => {
    const item = await page(context)
    await item.evaluate(() => {
      window.deniedCount = 0
      window.addEventListener('access-denied', () => window.deniedCount++)
    })
    await item.locator('form.login button').click()
    await item.getByText('Hãy nhập login id', { exact: true }).waitFor()
    await item.getByText('Hãy nhập password', { exact: true }).waitFor()
    await item.locator('[name=login]').fill('abc')
    await item.locator('[name=password]').fill('12345')
    await item.locator('form.login button').click()
    await item.getByText('Hãy nhập login id tối thiểu 4 ký tự', { exact: true }).waitFor()
    assert.equal(await item.locator('[name=login]').inputValue(), 'abc')
    await item.locator('[name=login]').fill(admin)
    await item.locator('[name=password]').fill('not-the-demo-password')
    const response = item.waitForResponse(response => response.url().endsWith('/api/auth/session.php') && response.status() === 401)
    await item.locator('form.login button').click()
    await response
    await item.locator('form.login [role=alert]').waitFor()
    assert.equal(await item.evaluate(() => window.deniedCount), 0)
    await login(item, admin)
  })

  await test('Invalid dates retain error, hide results and reset mode without navigation', async context => {
    const item = await page(context)
    await login(item, admin)
    await history(item)
    await item.locator('#book').fill('PHP')
    await search(item)
    const applied = item.url()
    let requests = 0
    item.on('request', request => { if (request.url().includes('/api/loans/history.php')) requests++ })
    await item.locator('#from').fill('2026-12-20')
    await item.locator('#to').fill('2026-12-01')
    await search(item)
    await item.locator('#mode').selectOption('reader')
    await settle(item)
    assert.equal(item.url(), applied)
    assert.equal(await item.locator('#mode').inputValue(), 'book')
    await item.getByText('Từ ngày phải trước hoặc bằng Đến ngày.', { exact: true }).waitFor()
    assert.equal(await item.locator('.no13-scope tbody tr').count(), 0)
    assert.equal(requests, 0)
    await item.locator('#from').fill('2020-01-01')
    await item.locator('#to').fill('2030-12-31')
    await search(item)
    await item.locator('.no13-scope tbody tr').first().waitFor()
    await item.locator('#mode').selectOption('reader')
    await settle(item)
    assert.equal(await item.locator('#mode').inputValue(), 'reader')
  })

  await test('Valid drafts stay unsubmitted while changing mode', async context => {
    const item = await page(context)
    await login(item, admin)
    await history(item)
    await item.locator('#book').fill('PHP')
    await search(item)
    await item.locator('#book').fill('MySQL')
    await item.locator('#from').fill('2020-01-01')
    for (const mode of ['reader', 'book']) {
      await item.locator('#mode').selectOption(mode)
      await settle(item)
      assert.equal(new URLSearchParams(item.url().split('?')[1]).get('book'), 'PHP')
      assert.equal(await item.locator('#book').inputValue(), 'MySQL')
      assert.equal(await item.locator('#from').inputValue(), '2020-01-01')
    }
    await search(item)
    assert.equal(new URLSearchParams(item.url().split('?')[1]).get('book'), 'MySQL')
  })

  await test('Reader Back/Forward and summary/detail hashes return home', async context => {
    const item = await page(context)
    await login(item, admin)
    await history(item)
    await item.locator('#book').fill('PHP')
    await search(item)
    await item.locator('.no13-scope tbody tr').first().getByRole('link', { name: 'Chi tiết' }).click()
    await settle(item)
    await logout(item)
    await login(item, reader)
    for (const method of ['goBack', 'goBack', 'goForward', 'goForward']) {
      await item[method]()
      await settle(item)
      await home(item)
    }
    for (const hash of ['/lich-su-muon', '/lich-su-muon/chi-tiet?book_id=1', '/lich-su-muon/chi-tiet?user_id=13001']) {
      await item.evaluate(hash => { location.hash = hash }, hash)
      await settle(item)
      await home(item)
    }
    assert.equal(await item.locator('.no13-scope').count(), 0)
  })

  await test('Admin Back/Forward and delayed session restoration retain valid detail', async context => {
    const item = await page(context)
    await login(item, admin)
    await history(item)
    const summary = item.url()
    await item.locator('.no13-scope tbody tr').first().getByRole('link', { name: 'Chi tiết' }).click()
    await settle(item)
    const detail = item.url()
    await item.goBack()
    await settle(item)
    assert.equal(item.url(), summary)
    await item.goForward()
    await settle(item)
    assert.equal(item.url(), detail)
    let release, started
    const gate = new Promise(resolve => { release = resolve })
    const seen = new Promise(resolve => { started = resolve })
    await item.route('**/api/auth/session.php', async route => {
      const response = await route.fetch()
      started()
      await gate
      await route.fulfill({ response })
    })
    try {
      const loading = item.reload({ waitUntil: 'domcontentloaded' })
      await seen
      await loading
      await item.getByText('Đang kiểm tra phiên…', { exact: true }).waitFor()
      assert.equal(item.url(), detail)
      release()
      await item.locator('.no13-scope tbody tr').first().waitFor()
      assert.equal(item.url(), detail)
    } finally {
      release()
      await item.unroute('**/api/auth/session.php')
    }
  })

  for (const status of [401, 403]) {
    for (const kind of ['summary', 'detail']) {
      await test(`Two tabs ${status}: stale admin ${kind} resets via access-denied`, async context => {
        const first = await page(context)
        await login(first, admin)
        await history(first)
        if (kind === 'detail') {
          await first.locator('.no13-scope tbody tr').first().getByRole('link', { name: 'Chi tiết' }).click()
          await settle(first)
        }
        await first.evaluate(() => {
          window.deniedCount = 0
          window.oldEventCount = 0
          window.addEventListener('access-denied', () => window.deniedCount++)
          window.addEventListener('session-expired', () => window.oldEventCount++)
        })
        const second = await page(context)
        await second.locator('.topbar').waitFor()
        await logout(second)
        if (status === 403) await login(second, reader)
        const response = first.waitForResponse(response => response.url().includes('/api/loans/history.php') && response.status() === status)
        if (kind === 'summary') await search(first)
        else await first.evaluate(() => { location.hash = '/lich-su-muon/chi-tiet?user_id=13001' })
        await response
        await first.locator('form.login').waitFor()
        await first.getByText('Phiên đăng nhập đã thay đổi hoặc hết hạn. Vui lòng đăng nhập lại.', { exact: true }).waitFor()
        assert.equal(await first.locator('.no13-scope, .topbar').count(), 0)
        assert.ok(!first.url().includes('lich-su-muon'))
        assert.equal(await first.evaluate(() => window.deniedCount), 1)
        assert.equal(await first.evaluate(() => window.oldEventCount), 0)
        if (status === 403) {
          await second.reload()
          await home(second)
          await second.getByRole('button', { name: 'Sách của tôi', exact: true }).waitFor()
        }
      })
    }
  }

  await test('Role changed to admin in another tab restores admin menu on reload', async context => {
    const first = await page(context)
    await login(first, reader)
    const second = await page(context)
    await second.locator('.topbar').waitFor()
    await logout(second)
    await login(second, admin)
    await first.reload()
    await first.getByRole('button', { name: 'Lịch sử mượn', exact: true }).waitFor()
    await history(first)
    await first.getByRole('button', { name: 'Trang chủ', exact: true }).click()
    await first.getByRole('button', { name: 'Thể loại', exact: true }).click()
    await first.locator('tbody tr').first().waitFor()
  })

  results.push({ test: 'No browser runtime errors', status: runtimeErrors.length ? 'FAIL' : 'PASS', errors: runtimeErrors })
} finally {
  await browser.close()
  const report = { results }
  if (output) fs.writeFileSync(path.join(output, 'history-results.json'), JSON.stringify(report, null, 2))
  console.log(JSON.stringify(report, null, 2))
}
if (results.some(item => item.status !== 'PASS')) process.exitCode = 1
