import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const url = 'http://127.0.0.1:5173'

async function signIn(page, login) {
  await page.fill('[name=login]', login)
  await page.fill('[name=password]', 'Library24!')
  await page.click('form.login button')
  await page.waitForSelector('summary')
}

async function signOut(page) {
  await page.click('summary')
  await page.getByText('Đăng xuất', { exact: true }).click()
  await page.waitForSelector('form.login')
}

const browser = await chromium.launch()
try {
  const context = await browser.newContext()
  context.setDefaultTimeout(5000)
  const first = await context.newPage()
  await first.goto(url)
  await first.click('form.login button')
  await first.getByText('Hãy nhập login id', { exact: true }).waitFor()
  await first.getByText('Hãy nhập password', { exact: true }).waitFor()

  await first.fill('[name=login]', 'abc')
  await first.fill('[name=password]', '12345')
  await first.click('form.login button')
  await first.getByText('Hãy nhập login id tối thiểu 4 ký tự').waitFor()
  await first.getByText('Hãy nhập mật khẩu tối thiểu 6 ký tự').waitFor()
  assert.equal(await first.inputValue('[name=login]'), 'abc')

  await signIn(first, 'admin001')
  await first.getByText('Thể loại', { exact: true }).click()
  await first.waitForSelector('tbody tr')

  // Hai tab dùng chung cookie. Tab đầu vẫn đang mở màn hình của thủ thư.
  const second = await context.newPage()
  await second.goto(url)
  await signOut(second)
  await signIn(second, 'an@example.com')
  const response = first.waitForResponse('**/categories/index.php?*')
  await first.getByText('Tìm kiếm', { exact: true }).click()
  assert.equal((await response).status(), 403)
  await first.waitForSelector('form.login')
  assert.equal(await first.locator('header, table').count(), 0)

  await second.reload()
  await second.getByText('Sách của tôi').waitFor()
  await signOut(second)

  await signIn(first, 'admin001')
  await second.reload()
  await signOut(second)
  const expired = first.waitForResponse('**/categories/index.php?*')
  await first.getByText('Thể loại', { exact: true }).click()
  assert.equal((await expired).status(), 401)
  await first.getByText(/Vui lòng đăng nhập lại/).waitFor()
  await first.waitForSelector('form.login')
  console.log('Đạt kiểm thử biểu mẫu và chuyển vai trò giữa hai tab.')
} finally {
  await browser.close()
}
