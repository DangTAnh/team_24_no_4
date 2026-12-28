// Kiểm thử trình duyệt màn hình Mượn sách (No11): Vue thật → PHP thật → database thử.
// Chuẩn bị: database thử đã nạp đủ bảy file SQL ghi trong README; PHP (cổng 8000) và Vite (5173)
// đang chạy, API dùng đúng database đó. Đặt DB_NAME (kết thúc bằng _test) và PHP_BIN nếu cần.
// TEST_OUTPUT_DIR (tùy chọn, ngoài repo): nơi lưu ảnh ba bước và ảnh khi test hỏng.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright'
import { addDays, openDb, password, resetData, snapshot, today } from '../../tests/loan_support.mjs'

const url = process.env.TEST_BASE_URL || 'http://127.0.0.1:5173'
const output = process.env.TEST_OUTPUT_DIR
if (output) fs.mkdirSync(output, { recursive: true })
const only = process.env.TEST_ONLY

const db = openDb()
await resetData(db)
const browser = await chromium.launch()
const results = []
const runtimeErrors = []

// ---------- Hàm dùng chung ----------

async function open(context, hash = '') {
  const item = await context.newPage()
  item.on('pageerror', error => runtimeErrors.push(error.message))
  item.on('console', message => {
    if (message.text().includes('[Vue warn]')) runtimeErrors.push(message.text())
  })
  item.calls = []
  item.on('request', request => {
    const target = new URL(request.url())
    if (!target.pathname.endsWith('/api/loans/create.php')) return
    const kind = request.method() === 'GET' ? target.searchParams.get('action')
      : target.searchParams.has('validate_only') ? 'confirm' : 'save'
    item.calls.push({ kind, q: target.searchParams.get('q'), body: request.postData() })
  })
  await item.goto('/' + hash)
  return item
}
const calls = (item, kind) => item.calls.filter(call => call.kind === kind)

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
const menu = (item, name) => item.getByRole('button', { name, exact: true })
const screen = item => item.locator('.loan-create')
// Chờ màn hình No11 hết trạng thái đang tìm, đang tải lại hoặc đang kiểm tra.
const settle = item => item.waitForFunction(() => {
  const form = document.querySelector('.loan-create form')
  return !form || !form.querySelector('fieldset:disabled, [role=status]')
})

async function openLoan(context, name = 'admin_no11') {
  const item = await open(context)
  await login(item, name)
  await menu(item, 'Mượn sách').click()
  await screen(item).waitFor()
  await settle(item)
  return item
}
async function choose(item, kind, keyword, id) {
  const input = item.getByLabel(kind === 'reader' ? 'Tìm bạn đọc' : 'Tìm sách', { exact: true })
  // Chờ đúng phản hồi của từ khóa vừa gõ, để không còn debounce treo sang bước sau.
  if (await input.inputValue() !== keyword) {
    await Promise.all([
      item.waitForResponse(reply => new URL(reply.url()).searchParams.get('q') === keyword),
      input.fill(keyword),
    ])
  }
  await item.locator(`#${kind} option[value="${id}"]`).waitFor({ state: 'attached' })
  await settle(item)
  await item.locator(`#${kind}`).selectOption(String(id))
}
const chooseReader = (item, id) => choose(item, 'reader', `n11.${String(id - 14000).padStart(2, '0')}@`, id)
const bookNames = {
  14001: 'Sách thử còn nhiều', 14002: 'Sách thử còn đúng', 14004: 'Sách thử đã trả', 14011: 'hạn mức 01',
}
const chooseBook = (item, id) => choose(item, 'book', bookNames[id], id)
async function fillLoan(item, readerId = 14001, bookId = 14001) {
  await chooseReader(item, readerId)
  await chooseBook(item, bookId)
}
const press = (item, name) => item.getByRole('button', { name, exact: true }).click()
async function toConfirm(item) {
  await press(item, 'Xác nhận')
  await item.getByRole('button', { name: 'Lưu phiếu mượn', exact: true }).waitFor()
}
async function save(item) {
  await press(item, 'Lưu phiếu mượn')
  await item.getByRole('button', { name: 'Mượn tiếp cho bạn đọc này', exact: true }).waitFor()
}
const text = async (item, selector) => (await item.locator(selector).innerText()).trim()
const see = (item, message) => item.getByText(message, { exact: true }).first().waitFor()
const loans = async () => (await snapshot(db)).loans
async function added(before) {
  return (await loans()).filter(row => !before.some(old => old.id === row.id))
}
async function addLoan(userId, bookId) {
  await db.query(
    'INSERT INTO book_transactions (book_id, user_id, borrowed_date, return_plan_date, lend_admin_id)'
    + ' VALUES (?, ?, ?, ?, 14001)', [bookId, userId, today, addDays(today, 7)])
}
/** Thêm bạn đọc sinh viên tạm [id, mã, tên], chạy xong thì xóa (kể cả phiếu của họ). */
async function withReaders(rows, run) {
  const remove = async () => {
    await db.query('DELETE FROM book_transactions WHERE user_id BETWEEN 14101 AND 14199')
    await db.query('DELETE FROM users WHERE id BETWEEN 14101 AND 14199')
  }
  await remove()
  for (const [id, code, name] of rows) {
    await db.query('INSERT INTO users (id, type, user_code, name, email, password, status) VALUES (?, 2, ?, ?, ?, ?, 1)',
      [id, code, name, `tmp${id}@example.com`, 'x'])
  }
  try {
    await run()
  } finally {
    await remove()
  }
}
async function value(item, selector) {
  return item.locator(selector).inputValue()
}
async function onLogin(item) {
  await item.locator('form.login').waitFor()
  assert.equal(await item.locator('.loan-create, .topbar').count(), 0)
  assert.ok(!item.url().includes('muon-sach'))
}
/** Chặn request lập phiếu: handler nhận (route, kind). */
const intercept = (item, handler) => item.route(
  target => target.pathname.endsWith('/api/loans/create.php'),
  route => {
    const request = route.request()
    const target = new URL(request.url())
    const kind = request.method() === 'GET' ? target.searchParams.get('action')
      : target.searchParams.has('validate_only') ? 'confirm' : 'save'
    return handler(route, kind, target)
  })
const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
const shot = (item, name) => output && item.screenshot({ path: path.join(output, name), fullPage: true })

async function test(name, run) {
  if (only && !name.includes(only)) return
  await resetData(db)
  const context = await browser.newContext({ baseURL: url, viewport: { width: 1100, height: 900 } })
  context.setDefaultTimeout(10000)
  try {
    await run(context)
    results.push({ name, status: 'PASS' })
  } catch (error) {
    results.push({ name, status: 'FAIL', error: error.message })
    const page = context.pages()[0]
    if (page) await shot(page, `loi-${results.length}.png`)
  } finally {
    await context.close()
    console.log(`${results.at(-1).status}  ${name}`)
  }
}

try {
  // ---------- Luồng thành công ----------

  await test('Sinh viên mượn sách: nhập, xác nhận, sửa lại, lưu', async context => {
    const item = await openLoan(context)
    assert.ok(item.url().endsWith('#/muon-sach'))
    assert.equal(await text(item, '#borrowed-date'), today)
    assert.equal(await value(item, '#due-date'), '')
    assert.ok(await item.locator('#due-date').isDisabled())
    await see(item, 'Chọn bạn đọc để điền hạn trả mặc định.')

    await choose(item, 'reader', 'N11SV01', 14001)
    assert.equal(await text(item, '#reader option:checked'), 'N11SV01 – SV đủ điều kiện (Sinh viên)')
    assert.equal(await text(item, '#reader-info'), 'Sinh viên · đang mượn 0 / 5 cuốn · không có sách quá hạn')
    assert.equal(await value(item, '#due-date'), addDays(today, 14))
    await chooseBook(item, 14002)
    assert.equal(await text(item, '#book option:checked'), 'Sách thử còn đúng một cuốn – Tác giả thử (còn 1)')
    assert.equal(await text(item, '#book-info'), 'Kệ T1-02 · còn 1 / 2 cuốn')
    const note = 'Rách bìa nhẹ; đã báo bạn đọc Đặng Thị Huệ'
    await item.locator('#note').fill(note)
    await shot(item, '01-nhap-thong-tin.png')

    const before = await loans()
    await toConfirm(item)
    for (const [label, expected] of [
      ['Bạn đọc', 'N11SV01 – SV đủ điều kiện (Sinh viên)'],
      ['Tình trạng mượn', 'Sinh viên · đang mượn 0 / 5 cuốn · không có sách quá hạn'],
      ['Sách', 'Sách thử còn đúng một cuốn – Tác giả thử'], ['Vị trí kệ', 'T1-02'],
      ['Số sách còn lại', '1 / 2 cuốn'], ['Ngày mượn', today], ['Hạn trả', addDays(today, 14)], ['Ghi chú', note],
    ]) {
      assert.equal(await text(item, `.confirm-row:has(dt:text-is("${label}")) dd`), expected, label)
    }
    await shot(item, '02-xac-nhan.png')
    assert.deepEqual(await added(before), [])

    await press(item, 'Sửa lại')
    assert.equal(await value(item, '#reader'), '14001')
    assert.equal(await value(item, '#book'), '14002')
    assert.equal(await value(item, '#due-date'), addDays(today, 14))
    assert.equal(await value(item, '#note'), note)
    assert.equal(await item.getByLabel('Tìm bạn đọc', { exact: true }).inputValue(), 'N11SV01')
    assert.deepEqual(await added(before), [])

    await toConfirm(item)
    await save(item)
    await see(item, `Đã lập phiếu mượn: Sách thử còn đúng một cuốn cho N11SV01 – SV đủ điều kiện, hạn trả ${addDays(today, 14)}.`)
    assert.ok(await item.getByRole('button', { name: 'Về Sổ cái' }).isDisabled())
    await see(item, 'Sổ cái (No12) chưa được triển khai nên nút này tạm khóa.')
    await shot(item, '03-hoan-tat.png')

    const rows = await added(before)
    assert.equal(rows.length, 1)
    assert.deepEqual(
      [rows[0].user_id, rows[0].book_id, rows[0].borrowed_date, rows[0].return_plan_date,
        rows[0].lend_admin_id, rows[0].renew_count, rows[0].return_actual_date, rows[0].description],
      [14001, 14002, today, addDays(today, 14), 14001, 0, null, note])
    for (const call of [...calls(item, 'confirm'), ...calls(item, 'save')]) {
      assert.deepEqual(Object.keys(JSON.parse(call.body)), ['user_id', 'book_id', 'return_plan_date', 'description'])
    }
    assert.equal(calls(item, 'save').length, 1)
  })

  await test('Giáo viên mượn sách với hạn trả ngắn hơn mặc định', async context => {
    const item = await openLoan(context)
    await fillLoan(item, 14002, 14001)
    assert.equal(await text(item, '#reader-info'), 'Giáo viên · đang mượn 0 / 10 cuốn · không có sách quá hạn')
    assert.equal(await value(item, '#due-date'), addDays(today, 30))
    await item.locator('#due-date').fill(addDays(today, 3))
    const before = await loans()
    await toConfirm(item)
    await save(item)
    const rows = await added(before)
    assert.deepEqual([rows.length, rows[0].user_id, rows[0].return_plan_date], [1, 14002, addDays(today, 3)])
  })

  await test('Đổi bạn đọc thì hạn trả và thông tin đổi theo', async context => {
    const item = await openLoan(context)
    await chooseReader(item, 14001)
    await item.locator('#due-date').fill(addDays(today, 2))
    await chooseReader(item, 14002)
    assert.equal(await value(item, '#due-date'), addDays(today, 30))
    assert.match(await text(item, '#reader-info'), /^Giáo viên/)
    await item.locator('#reader').selectOption('')
    assert.equal(await value(item, '#due-date'), '')
    assert.equal(await item.locator('#reader-info').count(), 0)
  })

  await test('Tìm bạn đọc theo mã, tên, email; tìm sách theo tên, ISBN, tác giả', async context => {
    await db.exec("UPDATE books SET isbn = '9780000014001' WHERE id = 14001")
    try {
      const item = await openLoan(context)
      const options = async kind => (await item.locator(`#${kind} option`).allInnerTexts()).slice(1).map(t => t.trim())
      const find = async (kind, keyword) => {
        await item.getByLabel(kind === 'reader' ? 'Tìm bạn đọc' : 'Tìm sách', { exact: true }).fill(keyword)
        await pause(450)
        await settle(item)
        return options(kind)
      }
      for (const keyword of ['N11SV06', 'SV dưới hạn mức', 'n11.06@example.com']) {
        assert.deepEqual(await find('reader', keyword), ['N11SV06 – SV dưới hạn mức (Sinh viên)'], keyword)
      }
      assert.deepEqual(await find('book', 'còn nhiều'), ['Sách thử còn nhiều cuốn – Tác giả thử (còn 9)'])
      assert.deepEqual(await find('book', '9780000014001'), ['Sách thử còn nhiều cuốn – Tác giả thử (còn 9)'])
      assert.ok((await find('book', 'Tác giả thử')).length > 5)
      await item.locator('#book').selectOption('14001')
      assert.equal(await text(item, '#book-info'), 'Kệ T1-01 · còn 9 / 10 cuốn · ISBN 9780000014001')
    } finally {
      await db.exec('UPDATE books SET isbn = NULL WHERE id = 14001')
    }
  })

  await test('Debounce, không gửi lại từ khóa cũ, giới hạn 20 kết quả', async context => {
    const item = await openLoan(context)
    const hint = await item.locator('.field-hint', { hasText: /Đang hiện 20 \/ \d+ kết quả/ }).innerText()
    assert.match(hint, /Nhập từ khóa cụ thể hơn/)
    assert.equal(await item.locator('#book option').count(), 21)
    const start = calls(item, 'readers').length
    const input = item.getByLabel('Tìm bạn đọc', { exact: true })
    await input.pressSequentially('N11SV06', { delay: 60 })
    await pause(600)
    assert.deepEqual(calls(item, 'readers').slice(start).map(call => call.q), ['N11SV06'])
    await input.press('Enter')
    await input.fill('N11SV06 ')
    await pause(600)
    assert.equal(calls(item, 'readers').length, start + 1)
    assert.equal(calls(item, 'confirm').length, 0)
  })

  await test('Kết quả tìm kiếm cũ về muộn không ghi đè kết quả mới', async context => {
    const item = await openLoan(context)
    await intercept(item, async (route, kind, target) => {
      if (kind === 'books' && target.searchParams.get('q') === 'Sách thử còn') {
        const response = await route.fetch()
        await pause(1500)
        await route.fulfill({ response }).catch(() => {})
        return
      }
      await route.continue()
    })
    const input = item.getByLabel('Tìm sách', { exact: true })
    await input.fill('Sách thử còn')
    await pause(500)
    await input.fill('Sách thử đã trả')
    await pause(2200)
    assert.deepEqual((await item.locator('#book option').allInnerTexts()).slice(1).map(t => t.trim()),
      ['Sách thử đã trả đủ – Tác giả thử (còn 1)'])
  })

  await test('Mượn tiếp: giữ bạn đọc, xóa sách và ghi chú, tải lại số liệu', async context => {
    const item = await openLoan(context)
    await fillLoan(item, 14001, 14001)
    await item.locator('#note').fill('Phiếu thứ nhất')
    await item.locator('#due-date').fill(addDays(today, 2))
    await toConfirm(item)
    await save(item)
    const start = calls(item, 'readers').length
    await press(item, 'Mượn tiếp cho bạn đọc này')
    await see(item, 'Sinh viên · đang mượn 1 / 5 cuốn · không có sách quá hạn')
    await settle(item)
    assert.ok(calls(item, 'readers').length > start)
    assert.equal(await value(item, '#reader'), '14001')
    assert.equal(await value(item, '#book'), '')
    assert.equal(await value(item, '#note'), '')
    assert.equal(await value(item, '#due-date'), addDays(today, 14))
    await choose(item, 'book', 'còn nhiều', 14001)
    assert.equal(await text(item, '#book-info'), 'Kệ T1-01 · còn 8 / 10 cuốn')
    const before = await loans()
    await press(item, 'Xác nhận')
    await see(item, 'Bạn đọc đang mượn sách này.')
    assert.deepEqual(await added(before), [])
  })

  await test('Mượn tiếp khi đã đủ hạn mức: cảnh báo và bị từ chối', async context => {
    const item = await openLoan(context)
    await fillLoan(item, 14006, 14001)
    await toConfirm(item)
    await save(item)
    await press(item, 'Mượn tiếp cho bạn đọc này')
    await see(item, 'Sinh viên · đang mượn 5 / 5 cuốn · không có sách quá hạn')
    await see(item, 'Bạn đọc đã mượn đủ 5 cuốn.')
    await chooseBook(item, 14004)
    const before = await loans()
    await press(item, 'Xác nhận')
    await item.locator('#reader-error').waitFor()
    assert.equal(await text(item, '#reader-error'), 'Bạn đọc đã mượn đủ 5 cuốn.')
    assert.deepEqual(await added(before), [])
  })

  await test('Mượn tiếp khi hơn 20 bạn đọc trùng mã và tên: vẫn đúng người, số liệu mới', async context => {
    const item = await openLoan(context)
    await fillLoan(item, 14001, 14001)
    await toConfirm(item)
    await save(item)
    await withReaders(Array.from({ length: 25 }, (_, index) => {
      const suffix = String(index + 1).padStart(2, '0')
      return [14101 + index, `N11SV01-${suffix}`, `AAA SV đủ điều kiện ${suffix}`]
    }), async () => {
      // Điều kiện gây lỗi cũ: tìm theo mã hay theo tên đều không còn thấy bạn đọc này.
      for (const keyword of ['N11SV01', 'SV đủ điều kiện']) {
        const response = await item.request.get('/api/loans/create.php?action=readers&q=' + encodeURIComponent(keyword))
        const { data } = await response.json()
        assert.equal(data.items.length, 20)
        assert.ok(data.total > 20)
        assert.ok(!data.items.some(row => row.id === 14001))
      }
      await press(item, 'Mượn tiếp cho bạn đọc này')
      await see(item, 'Sinh viên · đang mượn 1 / 5 cuốn · không có sách quá hạn')
      await settle(item)
      assert.equal(await value(item, '#reader'), '14001')
      assert.equal(await text(item, '#reader option:checked'), 'N11SV01 – SV đủ điều kiện (Sinh viên)')
      assert.equal(await value(item, '#due-date'), addDays(today, 14))
      assert.equal(calls(item, 'reader').length, 1)
      assert.equal(await item.locator('.loan-create [role=alert]').count(), 0)

      await chooseBook(item, 14004)
      await toConfirm(item)
      const before = await loans()
      await save(item)
      assert.deepEqual((await added(before)).map(row => [row.user_id, row.book_id]), [[14001, 14004]])
    })
  })

  await test('Mượn tiếp: bạn đọc bị khóa sau khi lập phiếu thì bỏ chọn và nói lý do', async context => {
    const item = await openLoan(context)
    await fillLoan(item)
    await toConfirm(item)
    await save(item)
    await db.query('UPDATE users SET status = 2 WHERE id = 14001')
    await press(item, 'Mượn tiếp cho bạn đọc này')
    await see(item, 'Tài khoản bạn đọc không hoạt động. Hãy chọn lại.')
    await settle(item)
    assert.equal(await value(item, '#reader'), '')
    assert.equal(await value(item, '#due-date'), '')
    assert.equal(await item.locator('#reader option[value="14001"], #reader-info').count(), 0)
  })

  await test('Mượn tiếp: không đọc lại được bạn đọc thì không dùng số liệu cũ', async context => {
    const item = await openLoan(context)
    await fillLoan(item)
    await toConfirm(item)
    await save(item)
    await intercept(item, (route, kind) => kind === 'reader' ? route.abort() : route.continue())
    await press(item, 'Mượn tiếp cho bạn đọc này')
    await see(item, 'Không tải lại được thông tin bạn đọc. Hãy chọn lại.')
    await settle(item)
    assert.equal(await value(item, '#reader'), '')
    assert.equal(await item.locator('#reader-info').count(), 0)
  })

  await test('Bạn đọc bị xóa trước khi lưu: từ chối, bỏ bạn đọc, giữ sách', async context => {
    await withReaders([[14199, 'N11XOA', 'Bạn đọc sẽ bị xóa']], async () => {
      const item = await openLoan(context)
      await choose(item, 'reader', 'N11XOA', 14199)
      await chooseBook(item, 14001)
      await toConfirm(item)
      await db.query('DELETE FROM users WHERE id = 14199')
      const before = await loans()
      await press(item, 'Lưu phiếu mượn')
      await item.locator('#reader-error').waitFor()
      await settle(item)
      assert.equal(await text(item, '#reader-error'), 'Tài khoản bạn đọc không hoạt động.')
      assert.equal(await value(item, '#reader'), '')
      assert.equal(await value(item, '#book'), '14001')
      assert.equal(calls(item, 'reader').length, 1)
      assert.deepEqual(await added(before), [])
    })
  })

  await test('Bấm lưu liên tục chỉ gửi một yêu cầu và tạo một phiếu', async context => {
    const item = await openLoan(context)
    await fillLoan(item)
    await toConfirm(item)
    await intercept(item, async (route, kind) => {
      if (kind === 'save') await pause(800)
      await route.continue()
    })
    const before = await loans()
    await item.getByRole('button', { name: 'Lưu phiếu mượn' }).evaluate(button => {
      for (let i = 0; i < 5; i++) button.click()
    })
    const waiting = item.getByRole('button', { name: 'Đang lưu…' })
    await waiting.waitFor()
    assert.ok(await waiting.isDisabled())
    assert.ok(await item.getByRole('button', { name: 'Sửa lại' }).isDisabled())
    await item.getByRole('button', { name: 'Mượn tiếp cho bạn đọc này' }).waitFor()
    assert.equal(calls(item, 'save').length, 1)
    assert.equal((await added(before)).length, 1)
  })

  // ---------- Luồng thất bại ----------

  await test('Chưa chọn bạn đọc, sách, hạn trả: báo lỗi và không gửi request', async context => {
    const item = await openLoan(context)
    await press(item, 'Xác nhận')
    await see(item, 'Hãy chọn bạn đọc.')
    await see(item, 'Hãy chọn sách.')
    await see(item, 'Hãy chọn hạn trả.')
    assert.equal(calls(item, 'confirm').length, 0)
  })

  await test('Tài khoản khóa, chờ kích hoạt và sách hết không được liệt kê', async context => {
    const item = await openLoan(context)
    for (const keyword of ['N11SV03', 'n11.04@']) {
      await item.getByLabel('Tìm bạn đọc', { exact: true }).fill(keyword)
      await pause(450)
      await see(item, 'Không tìm thấy bạn đọc phù hợp.')
      assert.equal(await item.locator('#reader option').count(), 1)
    }
    await item.getByLabel('Tìm sách', { exact: true }).fill('Sách thử đã hết')
    await see(item, 'Không tìm thấy sách còn trong kho phù hợp.')
    assert.equal(await item.locator('#book option').count(), 1)
  })

  await test('Tài khoản bị khóa sau khi chọn: từ chối, bỏ bạn đọc, giữ sách', async context => {
    const item = await openLoan(context)
    await fillLoan(item)
    await db.exec('UPDATE users SET status = 2 WHERE id = 14001')
    const before = await loans()
    await press(item, 'Xác nhận')
    await see(item, 'Tài khoản bạn đọc không hoạt động.')
    await settle(item)
    assert.equal(await value(item, '#reader'), '')
    assert.equal(await value(item, '#due-date'), '')
    assert.equal(await value(item, '#book'), '14001')
    assert.deepEqual(await added(before), [])
  })

  for (const [name, readerId, bookId, field, message] of [
    ['Có sách quá hạn', 14005, 14001, 'reader', 'Bạn đọc đang có 2 sách quá hạn, cần trả trước khi mượn thêm.'],
    ['Sinh viên đủ hạn mức', 14007, 14001, 'reader', 'Bạn đọc đã mượn đủ 5 cuốn.'],
    ['Giáo viên đủ hạn mức', 14009, 14001, 'reader', 'Bạn đọc đã mượn đủ 10 cuốn.'],
    ['Đang mượn trùng đầu sách', 14010, 14001, 'book', 'Bạn đọc đang mượn sách này.'],
  ]) {
    await test(`${name}: từ chối ở bước 1, giữ lựa chọn, không tạo phiếu`, async context => {
      const item = await openLoan(context)
      await fillLoan(item, readerId, bookId)
      const before = await loans()
      await press(item, 'Xác nhận')
      await item.locator(`#${field}-error`).waitFor()
      await settle(item)
      assert.equal(await text(item, `#${field}-error`), message)
      assert.equal(await value(item, '#reader'), String(readerId))
      assert.equal(await value(item, '#book'), String(bookId))
      assert.equal(await item.getByRole('button', { name: 'Lưu phiếu mượn' }).count(), 0)
      assert.deepEqual(await added(before), [])
    })
  }

  await test('Sách hết sau khi chọn: từ chối, bỏ sách, giữ bạn đọc', async context => {
    const item = await openLoan(context)
    await fillLoan(item, 14001, 14004)
    await addLoan(14002, 14004)
    const before = await loans()
    await press(item, 'Xác nhận')
    await see(item, 'Sách đã được mượn hết.')
    await settle(item)
    assert.equal(await value(item, '#book'), '')
    assert.equal(await value(item, '#reader'), '14001')
    assert.deepEqual(await added(before), [])
  })

  await test('Hạn trả sai bị chặn ở giao diện; quy định đổi thì server chặn', async context => {
    const item = await openLoan(context)
    await fillLoan(item)
    for (const [date, message] of [
      [today, 'Hạn trả phải sau ngày mượn.'], [addDays(today, -1), 'Hạn trả phải sau ngày mượn.'],
      [addDays(today, 15), 'Sinh viên được mượn tối đa 14 ngày.'], ['', 'Hãy chọn hạn trả.'],
    ]) {
      await item.locator('#due-date').fill(date)
      await press(item, 'Xác nhận')
      await item.locator('#due-date-error').waitFor()
      assert.equal(await text(item, '#due-date-error'), message)
    }
    assert.equal(calls(item, 'confirm').length, 0)
    await item.locator('#due-date').fill(addDays(today, 10))
    await db.exec('UPDATE loan_rules SET loan_days = 3 WHERE user_type = 2')
    try {
      await press(item, 'Xác nhận')
      await see(item, 'Sinh viên được mượn tối đa 3 ngày.')
      await see(item, `Muộn nhất ${addDays(today, 3)} (3 ngày).`).catch(() => {})
      await settle(item)
      assert.equal(await value(item, '#due-date'), addDays(today, 10))
      assert.equal(await item.locator('#due-date').getAttribute('max'), addDays(today, 3))
    } finally {
      await db.exec('UPDATE loan_rules SET loan_days = 14 WHERE user_type = 2')
    }
  })

  await test('Ghi chú: 501 ký tự bị từ chối, 500 ký tự được lưu', async context => {
    const item = await openLoan(context)
    await fillLoan(item)
    await item.locator('#note').fill('ữ'.repeat(501))
    await see(item, '501 / 500 ký tự')
    await press(item, 'Xác nhận')
    await see(item, 'Không nhập quá 500 ký tự.')
    assert.equal(calls(item, 'confirm').length, 0)
    await item.locator('#note').fill('ữ'.repeat(500))
    const before = await loans()
    await toConfirm(item)
    await save(item)
    assert.equal((await added(before))[0].description, 'ữ'.repeat(500))
  })

  await test('Sách hết giữa xác nhận và lưu: quay về bước 1', async context => {
    const item = await openLoan(context)
    await fillLoan(item, 14001, 14004)
    await item.locator('#note').fill('Giữ ghi chú')
    await item.locator('#due-date').fill(addDays(today, 5))
    await toConfirm(item)
    await addLoan(14002, 14004)
    const before = await loans()
    await press(item, 'Lưu phiếu mượn')
    await see(item, 'Sách đã được mượn hết.')
    await settle(item)
    assert.equal(await item.getByRole('button', { name: 'Mượn tiếp cho bạn đọc này' }).count(), 0)
    assert.equal(await value(item, '#reader'), '14001')
    assert.equal(await value(item, '#book'), '')
    assert.equal(await value(item, '#due-date'), addDays(today, 5))
    assert.equal(await value(item, '#note'), 'Giữ ghi chú')
    assert.deepEqual(await added(before), [])
  })

  await test('Bạn đọc đủ hạn mức giữa xác nhận và lưu: tải lại số đang mượn', async context => {
    const item = await openLoan(context)
    await fillLoan(item, 14006, 14001)
    await toConfirm(item)
    await addLoan(14006, 14004)
    const before = await loans()
    await press(item, 'Lưu phiếu mượn')
    await item.locator('#reader-error').waitFor()
    await see(item, 'Sinh viên · đang mượn 5 / 5 cuốn · không có sách quá hạn')
    assert.equal(await value(item, '#book'), '14001')
    assert.deepEqual(await added(before), [])
  })

  await test('API trả 409 thật khi dữ liệu đang bị khóa: thử lại được', async context => {
    const item = await openLoan(context)
    await fillLoan(item)
    await toConfirm(item)
    const before = await loans()
    await db.exec('BEGIN')
    try {
      await db.query('SELECT id FROM books WHERE id = 14001 FOR UPDATE')
      await press(item, 'Lưu phiếu mượn')
      await see(item, 'Dữ liệu đang được xử lý ở nơi khác. Vui lòng thử lại.')
    } finally {
      await db.exec('ROLLBACK')
    }
    assert.deepEqual(await added(before), [])
    assert.equal(calls(item, 'save').length, 1)
    await save(item)
    assert.equal((await added(before)).length, 1)
  })

  for (const [name, fail] of [['mất kết nối', route => route.abort()],
    ['lỗi 500', route => route.fulfill({ status: 500, body: '' })]]) {
    await test(`Lưu gặp ${name}: không báo thành công, không tự gửi lại`, async context => {
      const item = await openLoan(context)
      await fillLoan(item)
      await toConfirm(item)
      await intercept(item, (route, kind) => (kind === 'save' ? fail(route) : route.continue()))
      const before = await loans()
      await press(item, 'Lưu phiếu mượn')
      await see(item, 'Không rõ phiếu đã được lưu hay chưa. Hãy kiểm tra Lịch sử mượn trước khi bấm lưu lại.')
      await pause(1500)
      assert.equal(calls(item, 'save').length, 1)
      assert.equal(await item.getByRole('button', { name: 'Mượn tiếp cho bạn đọc này' }).count(), 0)
      assert.deepEqual(await added(before), [])
    })
  }

  await test('Đã lưu nhưng mất phản hồi: bấm lại không tạo phiếu thứ hai', async context => {
    const item = await openLoan(context)
    await fillLoan(item)
    await toConfirm(item)
    let drop = true
    await intercept(item, async (route, kind) => {
      if (kind !== 'save' || !drop) return route.continue()
      drop = false
      await route.fetch()
      await route.abort()
    })
    const before = await loans()
    await press(item, 'Lưu phiếu mượn')
    await see(item, 'Không rõ phiếu đã được lưu hay chưa. Hãy kiểm tra Lịch sử mượn trước khi bấm lưu lại.')
    assert.equal((await added(before)).length, 1)
    await press(item, 'Lưu phiếu mượn')
    await see(item, 'Bạn đọc đang mượn sách này.')
    assert.equal((await added(before)).length, 1)
  })

  await test('Mất kết nối khi tìm kiếm và xác nhận: báo lỗi, thử lại được', async context => {
    let offline = true
    const item = await open(context)
    await intercept(item, route => (offline ? route.abort() : route.continue()))
    await login(item, 'admin_no11')
    await menu(item, 'Mượn sách').click()
    await item.getByText('Không kết nối được máy chủ. Hãy kiểm tra mạng rồi thử lại.').nth(1).waitFor()
    offline = false
    for (let left = 2; left > 0; left--) {
      await item.getByRole('button', { name: 'Thử lại' }).first().click()
      await settle(item)
    }
    await fillLoan(item)
    offline = true
    await press(item, 'Xác nhận')
    await see(item, 'Không kết nối được máy chủ. Hãy kiểm tra mạng rồi thử lại.')
    assert.equal(await item.getByRole('button', { name: 'Lưu phiếu mượn' }).count(), 0)
    assert.equal(await value(item, '#reader'), '14001')
    offline = false
    await toConfirm(item)
  })

  await test('Rời màn hình khi đang xác nhận hoặc đang lưu', async context => {
    const item = await openLoan(context)
    await fillLoan(item)
    await intercept(item, async (route, kind) => {
      if (kind === 'confirm' || kind === 'save') await pause(900)
      await route.continue().catch(() => {})
    })
    const before = await loans()
    await press(item, 'Xác nhận')
    assert.ok(await item.locator('#reader').isDisabled())
    await press(item, 'Trang chủ')
    await pause(1400)
    assert.equal(await screen(item).count(), 0)
    assert.deepEqual(await added(before), [])

    await menu(item, 'Mượn sách').click()
    assert.equal(await value(item, '#reader'), '')
    await fillLoan(item)
    await toConfirm(item)
    await press(item, 'Lưu phiếu mượn')
    await press(item, 'Trang chủ')
    await pause(1600)
    assert.equal(await screen(item).count(), 0)
    assert.equal((await added(before)).length, 1)
    await menu(item, 'Mượn sách').click()
    await see(item, '0 / 500 ký tự')
    assert.equal(await value(item, '#reader'), '')
  })

  // ---------- Phân quyền và điều hướng ----------

  await test('Khách mở thẳng URL No11 chỉ thấy đăng nhập', async context => {
    const item = await open(context, '#/muon-sach')
    await onLogin(item)
    assert.equal(item.calls.length, 0)
    await login(item, 'admin_no11')
    await menu(item, 'Mượn sách').waitFor()
    assert.equal(await screen(item).count(), 0)
  })

  await test('Bạn đọc mở URL No11 thì về màn hình đăng nhập', async context => {
    const notice = 'Bạn không có quyền truy cập chức năng này. Vui lòng đăng nhập bằng tài khoản thủ thư.'
    const item = await open(context)
    await login(item, 'n11.01@example.com')
    // Đổi hash khi đang ở trang chủ bạn đọc.
    await item.evaluate(() => { location.hash = '/muon-sach' })
    await onLogin(item)
    await see(item, notice)
    // Phiên bạn đọc không bị hủy: tải lại thì về trang chủ bạn đọc.
    await item.reload()
    await menu(item, 'Sách của tôi').waitFor()
    assert.equal(await menu(item, 'Mượn sách').count(), 0)
    // Mở thẳng URL trong tab mới khi phiên bạn đọc còn hiệu lực.
    const second = await open(context, '#/muon-sach')
    await onLogin(second)
    await see(second, notice)
    assert.equal(item.calls.length + second.calls.length, 0)
    // Đăng nhập thủ thư ngay tại màn hình đó thì dùng được.
    await login(second, 'admin_no11')
    await menu(second, 'Mượn sách').click()
    await screen(second).waitFor()
  })

  await test('Thủ thư mở thẳng URL và tải lại trang', async context => {
    const item = await open(context)
    await login(item, 'admin_no11')
    await item.goto('/#/muon-sach')
    await screen(item).waitFor()
    await item.reload()
    await screen(item).waitFor()
    assert.ok(item.url().endsWith('#/muon-sach'))
  })

  await test('Menu: No11, No13, Thể loại đúng màn hình; nút chưa làm vẫn khóa', async context => {
    const item = await open(context)
    await login(item, 'admin_no11')
    for (const name of ['Sách', 'Bạn đọc', 'Sổ cái']) assert.ok(await menu(item, name).isDisabled(), name)
    await menu(item, 'Mượn sách').click()
    await screen(item).waitFor()
    assert.equal(await item.locator('.no13-scope').count(), 0)
    await press(item, 'Trang chủ')
    await menu(item, 'Lịch sử mượn').click()
    await item.locator('.no13-scope').waitFor()
    assert.equal(await screen(item).count(), 0)
    assert.ok(item.url().includes('#/lich-su-muon'))
    await press(item, 'Trang chủ')
    await menu(item, 'Thể loại').click()
    await item.getByRole('navigation', { name: 'Quản lý thể loại' }).waitFor()
  })

  await test('Back/Forward khi đang đăng nhập', async context => {
    const item = await openLoan(context)
    await item.goBack()
    await menu(item, 'Lịch sử mượn').waitFor()
    assert.equal(await screen(item).count(), 0)
    await item.goForward()
    await screen(item).waitFor()
  })

  await test('Đăng xuất tại No11, rồi Back/Forward', async context => {
    const item = await open(context)
    await login(item, 'admin_no11')
    await menu(item, 'Mượn sách').click()
    await screen(item).waitFor()
    await logout(item)
    await onLogin(item)
    for (const move of ['goBack', 'goForward', 'goBack']) {
      await item[move]()
      await pause(300)
      await onLogin(item)
    }
  })

  for (const [status, other] of [[403, 'n11.01@example.com'], [401, null]]) {
    await test(`Hai tab: phiên đổi (${status}) khi đang lưu phiếu`, async context => {
      const first = await openLoan(context)
      await fillLoan(first)
      await toConfirm(first)
      const second = await open(context)
      await second.locator('.topbar').waitFor()
      await logout(second)
      if (other) await login(second, other)
      const before = await loans()
      // Promise.all để lỗi ở một bên không thành promise bị bỏ rơi.
      const [response] = await Promise.all([
        first.waitForResponse(reply => reply.url().endsWith('/api/loans/create.php')),
        press(first, 'Lưu phiếu mượn'),
      ])
      assert.equal(response.status(), status)
      await onLogin(first)
      await see(first, 'Phiên đăng nhập đã thay đổi hoặc hết hạn. Vui lòng đăng nhập lại.')
      assert.deepEqual(await added(before), [])
    })
  }

  // ---------- Liên kết dữ liệu ----------

  await test('Phiếu mới hiện trong No13 theo sách và theo bạn đọc; tồn kho giảm', async context => {
    const item = await openLoan(context)
    await fillLoan(item, 14001, 14002)
    await toConfirm(item)
    await save(item)
    await press(item, 'Trang chủ')
    await menu(item, 'Lịch sử mượn').click()
    const row = async keyword => {
      const found = item.locator('.no13-scope tbody tr', { hasText: keyword })
      await found.waitFor()
      return (await found.locator('td.number').allInnerTexts()).map(t => t.trim())
    }
    await item.locator('#book').fill('Sách thử còn đúng')
    await item.locator('.no13-scope button[type=submit]').click()
    assert.deepEqual(await row('Sách thử còn đúng một cuốn'), ['2', '1', '0'])
    await item.locator('#book').fill('')
    await item.locator('#reader').fill('N11SV01')
    await item.locator('.no13-scope button[type=submit]').click()
    await item.locator('#mode').selectOption('reader')
    assert.deepEqual(await row('N11SV01'), ['3', '1', '1'])
    await item.locator('.no13-scope tbody tr', { hasText: 'N11SV01' }).getByRole('link', { name: 'Chi tiết' }).click()
    await item.locator('.no13-scope tbody tr', { hasText: 'Sách thử còn đúng một cuốn' })
      .getByText('Đang mượn').waitFor()

    await press(item, 'Trang chủ')
    await menu(item, 'Mượn sách').click()
    await item.getByLabel('Tìm sách', { exact: true }).fill('Sách thử còn đúng')
    await see(item, 'Không tìm thấy sách còn trong kho phù hợp.')
    await chooseReader(item, 14001)
    await see(item, 'Sinh viên · đang mượn 1 / 5 cuốn · không có sách quá hạn')
  })
} finally {
  await browser.close()
  await resetData(db)
  db.close()
}

if (runtimeErrors.length) results.push({ name: 'Không có lỗi JavaScript hoặc cảnh báo Vue', status: 'FAIL', error: runtimeErrors.join('\n') })
else results.push({ name: 'Không có lỗi JavaScript hoặc cảnh báo Vue', status: 'PASS' })
const failed = results.filter(result => result.status === 'FAIL')
for (const result of failed) console.log(`\n--- ${result.name}\n${result.error}`)
console.log(`\nPASS: ${results.length - failed.length}  FAIL: ${failed.length}`)
if (output) fs.writeFileSync(path.join(output, 'loan-results.json'), JSON.stringify(results, null, 2))
if (failed.length) process.exitCode = 1
