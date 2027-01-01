import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { chromium } from 'playwright'

const BASE_URL = process.env.TEST_BASE_URL || 'http://127.0.0.1:5173'
const ADMIN_LOGIN = process.env.TEST_ADMIN_LOGIN || 'admin001'
const READER_LOGIN = process.env.TEST_READER_LOGIN || 'an@example.com'
const PASSWORD = process.env.TEST_PASSWORD || 'Library24!'
const PHP_BIN = process.env.PHP_BIN || 'php'
const PHP_PREFIX_ARGS = process.env.PHP_PREFIX_ARGS ? JSON.parse(process.env.PHP_PREFIX_ARGS) : []
const COVER_DIR = path.resolve(process.cwd(), 'final-api/web/cover')

const VALID_PNG_BYTES = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360f8cf000000050101269963910000000049454e44ae426082',
  'hex',
)

const createdCategoryIds = []
const createdBookIds = []
const createdLoanIds = []
const createdCoverFiles = []
let tempCoverPath = ''

function runDbHelper(args) {
  const fullArgs = [...PHP_PREFIX_ARGS, 'tests/catalog_t3_db.php', ...args]
  return execFileSync(PHP_BIN, fullArgs, { encoding: 'utf8' }).trim()
}

async function signIn(page, login) {
  await page.fill('[name=login]', login)
  await page.fill('[name=password]', PASSWORD)
  await page.click('form.login button')
  await page.waitForSelector('summary')
}

async function signOut(page) {
  await page.click('summary')
  await page.getByText('Đăng xuất', { exact: true }).click()
  await page.waitForSelector('form.login')
}

const launchOptions = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
  ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
  : {}

const browser = await chromium.launch(launchOptions)

try {
  tempCoverPath = path.join(os.tmpdir(), `t3-cover-${Date.now()}.png`)
  fs.writeFileSync(tempCoverPath, VALID_PNG_BYTES)

  const context = await browser.newContext()
  context.setDefaultTimeout(8000)
  const page = await context.newPage()
  await page.goto(BASE_URL)
  await signIn(page, ADMIN_LOGIN)

  const suffix = String(Date.now()).slice(-4)
  const catCodeInit = `E2E${suffix}`
  const catNameInit = `Thể loại E2E ${suffix}`
  const catCodeEdited = `EDT${suffix}`
  const catNameEdited = `Thể loại E2E đã sửa ${suffix}`

  // 1. Tạo thể loại tạm (No3) để test sửa (No4) mà không làm bẩn seed
  await page.getByRole('button', { name: 'Thể loại', exact: true }).click()
  await page.waitForSelector('tbody tr')
  await page.getByRole('button', { name: '+ Thêm thể loại' }).click()
  await page.fill('#cat-code', catCodeInit)
  await page.fill('#cat-name', catNameInit)
  await page.fill('#cat-order', '777')
  await page.getByRole('button', { name: 'Xác nhận', exact: true }).click()
  await page.getByRole('button', { name: 'Đăng ký', exact: true }).click()
  await page.getByText('Bạn đã đăng ký thành công thể loại.').waitFor()
  const createdCatIdText = await page.locator('.confirm-box strong').first().textContent()
  const createdCatId = Number((createdCatIdText || '').replace('#', '').trim())
  assert.ok(createdCatId > 0)
  createdCategoryIds.push(createdCatId)

  await page.getByRole('button', { name: 'Trở về danh sách' }).click()
  await page.waitForSelector('tbody tr')

  // 2. Demo No4: Sửa thể loại, thử trùng mã/tên, lưu thành công rồi tải lại trang
  const catRow = page.locator('tbody tr', { hasText: catCodeInit })
  await catRow.getByRole('button', { name: 'Sửa', exact: true }).click()
  await page.waitForURL(new RegExp(`#/the-loai/${createdCatId}/sua$`))
  assert.equal(await page.inputValue('#edit-cat-code'), catCodeInit)
  assert.equal(await page.inputValue('#edit-cat-name'), catNameInit)

  // Thử mã trùng & tên trùng với thể loại khác
  await page.fill('#edit-cat-code', 'IT01')
  await page.fill('#edit-cat-name', 'Công nghệ thông tin')
  await page.getByRole('button', { name: 'Xác nhận', exact: true }).click()
  await page.getByText('Mã thể loại đã tồn tại.').waitFor()
  await page.getByText('Tên thể loại đã tồn tại.').waitFor()

  // Sửa hợp lệ -> Xác nhận -> Cập nhật -> Hoàn tất
  await page.fill('#edit-cat-code', catCodeEdited)
  await page.fill('#edit-cat-name', catNameEdited)
  await page.fill('#edit-cat-order', '778')
  await page.getByRole('button', { name: 'Xác nhận', exact: true }).click()
  await page.getByText('Vui lòng kiểm tra lại thông tin thể loại trước khi cập nhật:').waitFor()
  await page.getByRole('button', { name: 'Cập nhật', exact: true }).click()
  await page.getByText('Bạn đã cập nhật thành công thể loại.').waitFor()

  // Về danh sách và tải lại (F5) để kiểm tra dữ liệu lưu bền vững trong MySQL
  await page.getByRole('button', { name: 'Trở về danh sách' }).click()
  await page.reload()
  await page.locator('tbody tr', { hasText: catCodeEdited }).waitFor()
  await page.locator('tbody tr', { hasText: catNameEdited }).waitFor()

  // 3. Demo No6: Thêm sách 1 cuốn (thử ISBN sai & trùng, sau đó ISBN có gạch ngang + ảnh bìa)
  await page.getByRole('button', { name: 'Trang chủ', exact: true }).click()
  await page.getByRole('button', { name: 'Sách', exact: true }).click()
  await page.waitForURL(/#\/sach$/)
  await page.waitForSelector('tbody tr')
  await page.getByRole('button', { name: '+ Thêm sách' }).click()
  await page.waitForURL(/#\/sach\/them$/)

  const bookTitle = `Sách Demo T3 ${suffix}`
  const bookIsbnRaw = `978-604-88-${suffix}7`
  const bookIsbnClean = bookIsbnRaw.replace(/-/g, '')

  await page.selectOption('#book-category', String(createdCatId))
  await page.fill('#book-name', bookTitle)
  await page.fill('#book-author', 'Tác giả Demo T3')
  await page.fill('#book-publisher', 'NXB Demo T3')
  await page.fill('#book-year', '2025')
  await page.fill('#book-shelf', 'K1-09')
  await page.fill('#book-quantity', '1')

  // Thử ISBN sai định dạng
  await page.fill('#book-isbn', '123-45')
  await page.getByRole('button', { name: 'Xác nhận', exact: true }).click()
  await page.getByText('ISBN phải gồm 10 hoặc 13 chữ số.').waitFor()

  // Thử ISBN trùng seed
  await page.fill('#book-isbn', '978-604-323-6501')
  await page.getByRole('button', { name: 'Xác nhận', exact: true }).click()
  await page.getByText('ISBN đã tồn tại.').waitFor()

  // Nhập ISBN hợp lệ có gạch ngang + chọn ảnh bìa PNG
  await page.fill('#book-isbn', bookIsbnRaw)
  await page.setInputFiles('#book-cover', tempCoverPath)
  await page.fill('#book-description', 'Sách 1 cuốn để kiểm thử chuyển trạng thái hết sách.')
  await page.getByRole('button', { name: 'Xác nhận', exact: true }).click()

  // Bước 2: Kiểm tra ISBN đã bỏ dấu gạch ngang trên màn hình xác nhận
  await page.getByText('Vui lòng kiểm tra lại thông tin sách trước khi đăng ký:').waitFor()
  await page.getByText(bookIsbnClean, { exact: true }).waitFor()

  const createRespPromise = page.waitForResponse(
    (res) => res.url().includes('/api/books/index.php') && res.request().method() === 'POST',
  )
  await page.getByRole('button', { name: 'Đăng ký', exact: true }).click()
  const createResp = await createRespPromise
  assert.equal(createResp.status(), 201)
  const createdBookData = (await createResp.json()).data
  createdBookIds.push(createdBookData.id)
  if (createdBookData.cover) {
    createdCoverFiles.push(createdBookData.cover)
  }
  await page.getByText('Bạn đã đăng ký thành công sách.').waitFor()

  // 4. Demo No5: Tìm lại sách bằng bộ lọc + mở popup xem ảnh lớn
  await page.getByRole('button', { name: 'Trở về danh sách' }).click()
  await page.waitForURL(/#\/sach$/)
  await page.selectOption('#book-filter-category', String(createdCatId))
  await page.fill('#book-filter-keyword', bookIsbnRaw)
  await page.getByLabel('Còn sách').check()
  await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click()

  const bookRow = page.locator('tbody tr', { hasText: bookTitle })
  await bookRow.waitFor()
  await bookRow.getByText('Còn 1', { exact: true }).waitFor()

  // Bấm vào ảnh bìa mở popup xem ảnh cỡ lớn rồi đóng lại
  await bookRow.locator('.cover-thumb-btn').click()
  await page.locator('.lightbox-image').waitFor()
  await page.getByRole('button', { name: 'Đóng', exact: true }).click()
  assert.equal(await page.locator('.lightbox-image').count(), 0)

  // 5. Demo liên thông C: lập 1 phiếu quá hạn chưa trả -> tải lại trang -> sách chuyển sang Hết (0 cuốn)
  const loanId = Number(
    runDbHelper(['insert-loan', String(createdBookData.id), '13001', '2026-01-01', '2026-01-15']),
  )
  assert.ok(loanId > 0)
  createdLoanIds.push(loanId)

  await page.reload()
  await page.selectOption('#book-filter-category', String(createdCatId))
  await page.fill('#book-filter-keyword', bookIsbnClean)
  await page.getByLabel('Hết sách (đang được mượn hết)').check()
  await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click()

  const emptyRow = page.locator('tbody tr', { hasText: bookTitle })
  await emptyRow.waitFor()
  await emptyRow.getByText('Hết', { exact: true }).waitFor()
  await emptyRow.getByText('0 cuốn', { exact: true }).waitFor()

  // 6. Bạn đọc không thể mở route admin
  await signOut(page)
  await signIn(page, READER_LOGIN)
  await page.goto(`${BASE_URL}/#/sach`)
  await page.waitForURL(/#\/$/)
  await page.getByText('Sách của tôi').waitFor()

  console.log('Đạt toàn bộ kiểm thử E2E Playwright T3 (No4, No5, No6 và luồng hết sách liên thông).')
} finally {
  await browser.close()
  runDbHelper([
    'cleanup',
    createdLoanIds.join(',') || '-',
    createdBookIds.join(',') || '-',
    createdCategoryIds.join(',') || '-',
  ])
  for (const file of createdCoverFiles) {
    const filePath = path.join(COVER_DIR, file)
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath)
    }
  }
  if (tempCoverPath && fs.existsSync(tempCoverPath)) {
    fs.unlinkSync(tempCoverPath)
  }
}
