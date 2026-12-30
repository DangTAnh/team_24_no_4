// Kiểm thử HTTP API lập phiếu mượn (No11). Tự chạy PHP server ở cổng 8010.
// Chuẩn bị: database thử đã nạp auth.sql, catalog.sql, loans.sql. Test tự nạp fixtures.sql của No11.
// Chạy: đặt DB_NAME=library_no11_test rồi: node tests/loan_api.mjs
import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'
import { addDays, openDb, resetData, snapshot, startServer, today } from './loan_support.mjs'

const url = '/loans/create.php'
let db, server, admin, reader

before(async () => {
  db = openDb()
  await resetData(db)
  server = await startServer(8010)
  admin = await server.signIn('admin_no11')
  reader = await server.signIn('n11.01@example.com')
})
beforeEach(() => resetData(db))
after(async () => {
  server?.stop()
  if (db) {
    await resetData(db)
    db.close()
  }
})

const search = (action, q, cookie = admin) =>
  server.call(`${url}?action=${action}&q=${encodeURIComponent(q)}`, { cookie })
const confirm = (body, cookie = admin) =>
  server.call(url + '?validate_only=1', { method: 'POST', cookie, body })
const save = (body, cookie = admin) => server.call(url, { method: 'POST', cookie, body })
const loan = (user_id = 14001, book_id = 14001, extra = {}) =>
  ({ user_id, book_id, return_plan_date: addDays(today, 7), ...extra })
const newLoans = async since => (await snapshot(db)).loans.filter(row => !since.loans.some(old => old.id === row.id))

/** Xác nhận và lưu đều trả 422 đúng lỗi, database không đổi. */
async function rejected(body, errors) {
  const before = await snapshot(db)
  for (const send of [confirm, save]) {
    const response = await send(body)
    assert.equal(response.status, 422, `${JSON.stringify(body)} → ${response.text}`)
    assert.equal(response.body.success, false)
    assert.deepEqual(response.body.errors, errors, JSON.stringify(body))
  }
  assert.deepEqual(await snapshot(db), before)
}

/** Lưu thành công tạo đúng một phiếu; trả về phiếu đó. */
async function saved(body, cookie = admin) {
  const before = await snapshot(db)
  const response = await save(body, cookie)
  assert.equal(response.status, 201, response.text)
  const rows = await newLoans(before)
  assert.equal(rows.length, 1)
  assert.equal(rows[0].id, response.body.data.id)
  return { row: rows[0], data: response.body.data }
}

const byId = (id, cookie = admin) =>
  server.call(`${url}?action=reader${id === undefined ? '' : `&id=${encodeURIComponent(id)}`}`, { cookie })

// ---------- Phân quyền ----------

test('khách bị từ chối 401 ở cả năm thao tác, không ghi gì', async () => {
  const before = await snapshot(db)
  for (const response of [await search('readers', '', null), await search('books', '', null),
    await byId(14001, null), await confirm(loan(), null), await save(loan(), null)]) {
    assert.equal(response.status, 401)
    assert.equal(response.body.data, null)
  }
  assert.deepEqual(await snapshot(db), before)
})

test('bạn đọc bị từ chối 403 ở cả năm thao tác, không ghi gì', async () => {
  const before = await snapshot(db)
  for (const response of [await search('readers', '', reader), await search('books', '', reader),
    await byId(14001, reader), await byId(14006, reader), await confirm(loan(), reader), await save(loan(), reader)]) {
    assert.equal(response.status, 403)
    assert.equal(response.body.data, null)
  }
  assert.deepEqual(await snapshot(db), before)
})

test('phiên đã đăng xuất không dùng lại được', async () => {
  const cookie = await server.signIn('admin_no11')
  assert.equal((await search('books', '', cookie)).status, 200)
  assert.equal((await server.call('/auth/session.php', { method: 'DELETE', cookie })).status, 200)
  assert.equal((await search('books', '', cookie)).status, 401)
  assert.equal((await save(loan(), cookie)).status, 401)
})

test('ID thủ thư, ngày mượn và số liệu do client gửi bị bỏ qua', async () => {
  const forged = { lend_admin_id: 14002, borrowed_date: '2000-01-01', renew_count: 9, id: 1,
    return_actual_date: today, return_admin_id: 14002, max_books: 99, available: 99 }
  const { row } = await saved(loan(14001, 14001, forged))
  assert.equal(row.lend_admin_id, 14001)
  assert.equal(row.borrowed_date, today)
  assert.equal(row.renew_count, 0)
  assert.equal(row.return_actual_date, null)
  assert.equal(row.return_admin_id, null)
  assert.notEqual(row.id, 1)
  await rejected(loan(14007, 14001, { max_books: 99 }), { user_id: 'Bạn đọc đã mượn đủ 5 cuốn.' })
})

test('ID thủ thư lấy theo phiên đăng nhập', async () => {
  const { row } = await saved(loan(), await server.signIn('admin_no11_b'))
  assert.equal(row.lend_admin_id, 14002)
})

// ---------- Đọc lại bạn đọc theo ID ----------

test('đọc theo ID: đúng người, chỉ trường cần thiết, số đang mượn cập nhật', async () => {
  const response = await byId(14006)
  assert.equal(response.status, 200, response.text)
  assert.equal(response.body.data.borrowed_date, today)
  assert.deepEqual(response.body.data.reader, {
    id: 14006, user_code: 'N11SV06', name: 'SV dưới hạn mức', type: 2, type_label: 'Sinh viên',
    open_count: 4, overdue_count: 0, max_books: 5, loan_days: 14, default_due_date: addDays(today, 14),
  })
  await saved(loan(14006, 14001))
  assert.equal((await byId(14006)).body.data.reader.open_count, 5)
})

test('đọc theo ID: bạn đọc quá hạn hoặc đủ hạn mức vẫn có số liệu để cảnh báo', async () => {
  assert.equal((await byId(14005)).body.data.reader.overdue_count, 2)
  const full = (await byId(14009)).body.data.reader
  assert.deepEqual([full.open_count, full.max_books, full.loan_days], [10, 10, 30])
})

test('đọc theo ID: bị khóa, chờ kích hoạt, không tồn tại', async () => {
  await db.query('UPDATE users SET status = 2 WHERE id = 14001')
  for (const id of [14001, 14003, 14004]) {
    const response = await byId(id)
    assert.equal(response.status, 422, response.text)
    assert.equal(response.body.data, null)
    assert.deepEqual(response.body.errors, { user_id: 'Tài khoản bạn đọc không hoạt động.' })
  }
  const missing = await byId(99999999)
  assert.equal(missing.status, 404, missing.text)
  assert.equal(missing.body.data, null)
})

test('đọc theo ID: ID không hợp lệ', async () => {
  const values = [undefined, '', '0', '-1', 'abc', '1.5', '14001abc', '014001', '1 OR 1=1', '99999999999999999999']
  for (const id of values) {
    const response = await byId(id)
    assert.equal(response.status, 422, `${id} → ${response.text}`)
    assert.deepEqual(response.body.errors, { id: 'ID bạn đọc không hợp lệ.' })
  }
  const array = await server.call(url + '?action=reader&id[]=14001', { cookie: admin })
  assert.equal(array.status, 422, array.text)
})

// ---------- Tìm kiếm ----------

test('tìm bạn đọc theo mã, tên, email; chỉ tài khoản hoạt động', async () => {
  for (const [keyword, id] of [['N11SV06', 14006], ['SV dưới hạn mức', 14006], ['n11.06@', 14006]]) {
    const { body } = await search('readers', keyword)
    assert.deepEqual(body.data.items.map(item => item.id), [id], keyword)
  }
  const { body } = await search('readers', 'n11.')
  assert.equal(body.data.total, 8)
  assert.deepEqual(body.data.items.map(item => item.id).sort(),
    [14001, 14002, 14005, 14006, 14007, 14008, 14009, 14010])
  assert.equal((await search('readers', 'N11SV03')).body.data.total, 0)
  assert.equal((await search('readers', 'n11.04@')).body.data.total, 0)
})

test('kết quả bạn đọc đủ thông tin mượn và không lộ dữ liệu thừa', async () => {
  const { body, text } = await search('readers', 'N11SV06')
  assert.deepEqual(body.data.items[0], {
    id: 14006, user_code: 'N11SV06', name: 'SV dưới hạn mức', type: 2, type_label: 'Sinh viên',
    open_count: 4, overdue_count: 0, max_books: 5, loan_days: 14, default_due_date: addDays(today, 14),
  })
  assert.equal(body.data.borrowed_date, today)
  assert.doesNotMatch(text, /password|email|reset|\$2y\$/)
  const overdue = (await search('readers', 'N11SV05')).body.data.items[0]
  assert.deepEqual([overdue.open_count, overdue.overdue_count], [2, 2])
  const teacher = (await search('readers', 'N11GV02')).body.data.items[0]
  assert.deepEqual([teacher.type_label, teacher.max_books, teacher.loan_days, teacher.default_due_date],
    ['Giáo viên', 10, 30, addDays(today, 30)])
})

test('tìm sách theo tên, tác giả, ISBN; ẩn sách đã hết; phiếu quá hạn vẫn bị trừ', async () => {
  const byName = (await search('books', 'Sách thử còn đúng')).body.data
  assert.deepEqual(byName.items, [{ id: 14002, name: 'Sách thử còn đúng một cuốn', author: 'Tác giả thử',
    isbn: null, shelf: 'T1-02', quantity: 2, open_count: 1, available: 1 }])
  assert.equal((await search('books', 'Sách thử đã hết')).body.data.total, 0)
  const byAuthor = (await search('books', 'Tác giả thử')).body.data
  assert.equal(byAuthor.total, 13)
  assert.ok(!byAuthor.items.some(item => item.id === 14003))
  await db.exec("UPDATE books SET isbn = '9780000014001' WHERE id = 14001")
  try {
    assert.deepEqual((await search('books', '9780000014001')).body.data.items.map(item => item.id), [14001])
  } finally {
    await db.exec('UPDATE books SET isbn = NULL WHERE id = 14001')
  }
})

test('ký tự % _ và chuỗi SQL được coi là chữ thường; giới hạn 20 dòng', async () => {
  for (const action of ['readers', 'books']) {
    for (const keyword of ['%', '_', "' OR 1=1 -- ", '!']) {
      const response = await search(action, keyword)
      assert.equal(response.status, 200)
      assert.equal(response.body.data.total, 0, `${action} ${keyword}`)
    }
    const all = (await search(action, '')).body.data
    assert.ok(all.items.length <= 20 && all.total >= all.items.length)
  }
})

test('tham số tìm kiếm sai kiểu bị từ chối', async () => {
  for (const query of ['', '?action=x', '?action[]=books', '?action=books&q[]=a',
    '?action=readers&q=' + 'a'.repeat(101), '?action=books&q=%FF']) {
    const response = await server.call(url + query, { cookie: admin })
    assert.equal(response.status, 422, query)
  }
})

// ---------- HTTP và kiểu dữ liệu ----------

test('method, nội dung và Origin không hợp lệ', async () => {
  for (const method of ['PUT', 'DELETE', 'PATCH']) {
    const response = await server.call(url, { method, cookie: admin })
    assert.equal(response.status, 405, method)
    assert.equal(response.headers.get('allow'), 'GET, POST')
  }
  for (const [body, headers, status] of [['{sai', {}, 400], ['[]', {}, 400], ['"a"', {}, 400], ['', {}, 400],
    ['{}', { 'Content-Type': 'text/plain' }, 415]]) {
    const response = await server.call(url, { method: 'POST', cookie: admin, body, headers })
    assert.equal(response.status, status, body)
  }
  const foreign = await server.call(url, { method: 'POST', cookie: admin, body: loan(),
    headers: { Origin: 'http://evil.example' } })
  assert.equal(foreign.status, 403)
  const preflight = await server.call(url, { method: 'OPTIONS', headers: { Origin: 'http://localhost:5173' } })
  assert.equal(preflight.status, 204)
})

test('validate_only sai giá trị không được lưu nhầm phiếu', async () => {
  const before = await snapshot(db)
  for (const query of ['?validate_only=0', '?validate_only=true', '?validate_only=', '?validate_only',
    '?validate_only[]=1']) {
    const response = await server.call(url + query, { method: 'POST', cookie: admin, body: loan() })
    assert.equal(response.status, 422, query)
  }
  assert.deepEqual(await snapshot(db), before)
})

test('ID sai kiểu hoặc thiếu', async () => {
  const messages = { user_id: 'Hãy chọn bạn đọc.', book_id: 'Hãy chọn sách.' }
  for (const [field, message] of Object.entries(messages)) {
    for (const value of [undefined, null, '', 'abc', 0, -1, 1.5, true, [], [14001], {}, '1e3', 1e30]) {
      await rejected({ ...loan(), [field]: value }, { [field]: message })
    }
  }
  await rejected({}, messages)
})

test('ID không tồn tại', async () => {
  await rejected(loan(999999, 14001), { user_id: 'Tài khoản bạn đọc không hoạt động.' })
  await rejected(loan(14001, 999999), { book_id: 'Hãy chọn sách.' })
})

test('ID dạng chuỗi số được chấp nhận', async () => {
  const { row } = await saved(loan('14001', '14001'))
  assert.deepEqual([row.user_id, row.book_id], [14001, 14001])
})

// ---------- Hạn trả và ghi chú ----------

test('hạn trả sai kiểu, sai dạng, không sau ngày mượn', async () => {
  const cases = [
    [undefined, 'Hãy chọn hạn trả.'], [null, 'Hãy chọn hạn trả.'], ['', 'Hãy chọn hạn trả.'],
    [20270101, 'Hạn trả không hợp lệ.'], [[], 'Hạn trả không hợp lệ.'], [{}, 'Hạn trả không hợp lệ.'],
    ['abc', 'Hạn trả không hợp lệ.'], ['2027-02-30', 'Hạn trả không hợp lệ.'],
    ['2027-1-5', 'Hạn trả không hợp lệ.'], ['05/01/2027', 'Hạn trả không hợp lệ.'],
    [addDays(today, 3) + '\n', 'Hạn trả không hợp lệ.'],
    [today, 'Hạn trả phải sau ngày mượn.'], [addDays(today, -1), 'Hạn trả phải sau ngày mượn.'],
  ]
  for (const [value, message] of cases) {
    await rejected(loan(14001, 14001, { return_plan_date: value }), { return_plan_date: message })
  }
})

for (const [label, userId, days] of [['Sinh viên', 14001, 14], ['Giáo viên', 14002, 30]]) {
  test(`${label}: hạn 1 ngày và đúng ${days} ngày được mượn, ${days + 1} ngày bị từ chối`, async () => {
    await rejected(loan(userId, 14001, { return_plan_date: addDays(today, days + 1) }),
      { return_plan_date: `${label} được mượn tối đa ${days} ngày.` })
    const longest = await saved(loan(userId, 14001, { return_plan_date: addDays(today, days) }))
    assert.equal(longest.row.return_plan_date, addDays(today, days))
    const shortest = await saved(loan(userId, 14011, { return_plan_date: addDays(today, 1) }))
    assert.equal(shortest.row.return_plan_date, addDays(today, 1))
  })
}

test('ghi chú: rỗng lưu NULL, giữ tiếng Việt, đúng 500 ký tự được, 501 bị từ chối', async () => {
  const exact = 'ữ'.repeat(500)
  const cases = [[undefined, null], [null, null], ['', null], ['   ', null], [exact, exact],
    ['  Rách bìa; gãy gáy — kệ Đặng Thị Huệ 📚  ', 'Rách bìa; gãy gáy — kệ Đặng Thị Huệ 📚']]
  for (const [input, stored] of cases) {
    await resetData(db)
    const { row } = await saved(loan(14001, 14001, { description: input }))
    assert.equal(row.description, stored)
  }
  await resetData(db)
  await rejected(loan(14001, 14001, { description: exact + 'a' }), { description: 'Không nhập quá 500 ký tự.' })
  for (const value of [5, true, [], {}]) {
    await rejected(loan(14001, 14001, { description: value }), { description: 'Ghi chú phải là chuỗi ký tự.' })
  }
})

// ---------- Nghiệp vụ ----------

test('xác nhận trả đủ thông tin và không thay đổi database', async () => {
  const before = await snapshot(db)
  const response = await confirm(loan(14001, 14002, { description: 'Bìa cũ' }))
  assert.equal(response.status, 200, response.text)
  const { data } = response.body
  assert.deepEqual(Object.keys(data), ['reader', 'book', 'borrowed_date', 'return_plan_date', 'description'])
  assert.deepEqual([data.reader.user_code, data.reader.open_count, data.reader.max_books], ['N11SV01', 0, 5])
  assert.deepEqual([data.book.shelf, data.book.quantity, data.book.open_count, data.book.available],
    ['T1-02', 2, 1, 1])
  assert.deepEqual([data.borrowed_date, data.return_plan_date, data.description], [today, addDays(today, 7), 'Bìa cũ'])
  assert.deepEqual(await snapshot(db), before)
})

test('lưu thành công ghi đúng một phiếu với đủ trường', async () => {
  const { row, data } = await saved(loan(14001, 14002, { description: 'Bìa cũ' }))
  assert.deepEqual(
    [row.book_id, row.user_id, row.borrowed_date, row.return_plan_date, row.return_actual_date,
      row.renew_count, row.lend_admin_id, row.return_admin_id, row.description],
    [14002, 14001, today, addDays(today, 7), null, 0, 14001, null, 'Bìa cũ'])
  assert.ok(row.created && row.updated)
  assert.deepEqual([data.reader.open_count, data.book.open_count, data.book.available], [1, 2, 0])
  assert.equal((await search('books', 'Sách thử còn đúng')).body.data.total, 0)
})

test('tài khoản khóa và chưa kích hoạt', async () => {
  for (const userId of [14003, 14004]) {
    await rejected(loan(userId), { user_id: 'Tài khoản bạn đọc không hoạt động.' })
  }
})

test('quá hạn, đủ hạn mức, trùng đầu sách, sách hết', async () => {
  await rejected(loan(14005), { user_id: 'Bạn đọc đang có 2 sách quá hạn, cần trả trước khi mượn thêm.' })
  await rejected(loan(14007), { user_id: 'Bạn đọc đã mượn đủ 5 cuốn.' })
  await rejected(loan(14009), { user_id: 'Bạn đọc đã mượn đủ 10 cuốn.' })
  await rejected(loan(14010, 14001), { book_id: 'Bạn đọc đang mượn sách này.' })
  await rejected(loan(14001, 14003), { book_id: 'Sách đã được mượn hết.' })
})

test('còn một lượt thì mượn được, sau đó hết lượt', async () => {
  for (const [userId, max] of [[14006, 5], [14008, 10]]) {
    const { data } = await saved(loan(userId, 14001))
    assert.equal(data.reader.open_count, max)
    await rejected(loan(userId, 14002), { user_id: `Bạn đọc đã mượn đủ ${max} cuốn.` })
  }
})

test('thiếu quy định mượn', async () => {
  await db.exec('UPDATE loan_rules SET user_type = 92 WHERE user_type = 2')
  try {
    await rejected(loan(), { user_id: 'Chưa có quy định mượn hợp lệ cho loại bạn đọc này.' })
    const item = (await search('readers', 'N11SV01')).body.data.items[0]
    assert.deepEqual([item.max_books, item.default_due_date], [null, null])
  } finally {
    await db.exec('UPDATE loan_rules SET user_type = 2 WHERE user_type = 92')
  }
})

test('cuốn cuối bị mượn sau khi xác nhận thì lưu bị từ chối', async () => {
  assert.equal((await confirm(loan(14001, 14004))).status, 200)
  await saved(loan(14002, 14004))
  const before = await snapshot(db)
  const response = await save(loan(14001, 14004))
  assert.equal(response.status, 422)
  assert.deepEqual(response.body.errors, { book_id: 'Sách đã được mượn hết.' })
  assert.deepEqual(await snapshot(db), before)
})

test('tài khoản bị khóa sau khi xác nhận thì lưu bị từ chối', async () => {
  assert.equal((await confirm(loan())).status, 200)
  await db.exec('UPDATE users SET status = 2 WHERE id = 14001')
  const before = await snapshot(db)
  const response = await save(loan())
  assert.equal(response.status, 422)
  assert.deepEqual(response.body.errors, { user_id: 'Tài khoản bạn đọc không hoạt động.' })
  assert.deepEqual(await snapshot(db), before)
})

test('gửi lại yêu cầu lưu không tạo phiếu thứ hai', async () => {
  await saved(loan())
  await rejected(loan(), { book_id: 'Bạn đọc đang mượn sách này.' })
})

test('INSERT lỗi thì rollback, nhả khóa và không lộ chi tiết', async () => {
  await db.exec("CREATE TRIGGER no11_test_fail BEFORE INSERT ON book_transactions FOR EACH ROW"
    + " SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'no11 secret detail'")
  const before = await snapshot(db)
  try {
    const response = await save(loan())
    assert.equal(response.status, 500, response.text)
    assert.equal(response.body.success, false)
    assert.doesNotMatch(response.text, /secret|SQL|PDO|trigger|Stack|library_/i)
    assert.deepEqual(await snapshot(db), before)
    // Khóa được lấy ngay nghĩa là giao dịch lỗi đã nhả khóa.
    await db.exec('BEGIN')
    await db.query('SELECT id FROM users WHERE id = 14001 FOR UPDATE')
    await db.query('SELECT id FROM books WHERE id = 14001 FOR UPDATE')
    await db.exec('ROLLBACK')
  } finally {
    await db.exec('DROP TRIGGER IF EXISTS no11_test_fail')
  }
  await saved(loan())
})

// ---------- Liên kết với No13 và tồn kho ----------

test('phiếu mới xuất hiện trong No13 theo sách và theo bạn đọc', async () => {
  const history = async query =>
    (await server.call('/loans/history.php?' + query, { cookie: admin })).body.data.items
  const count = async (query, key, id) =>
    (await history(query)).find(item => item[key] === id) ?? { loan_count: 0, borrowing_count: 0 }
  const oldBook = await count('mode=book', 'book_id', 14001)
  const oldReader = await count('mode=reader', 'user_id', 14002)

  const { row } = await saved(loan(14002, 14001))

  for (const [now, old] of [[await count('mode=book', 'book_id', 14001), oldBook],
    [await count('mode=reader', 'user_id', 14002), oldReader]]) {
    assert.equal(now.loan_count, old.loan_count + 1)
    assert.equal(now.borrowing_count, old.borrowing_count + 1)
  }
  for (const query of ['book_id=14001', 'user_id=14002']) {
    const detail = (await history(query)).find(item => item.id === row.id)
    assert.deepEqual([detail?.book_id, detail?.user_id, detail?.status], [14001, 14002, 'borrowing'], query)
  }
})

test('tồn kho tính bằng SQL giảm đúng một sau khi lập phiếu', async () => {
  const available = async () => (await db.query(
    'SELECT b.quantity - COUNT(t.id) AS available FROM books b LEFT JOIN book_transactions t'
    + ' ON t.book_id = b.id AND t.return_actual_date IS NULL WHERE b.id = 14001 GROUP BY b.id, b.quantity'))[0]
    .available
  const before = Number(await available())
  await saved(loan())
  assert.equal(Number(await available()), before - 1)
  assert.equal((await db.query('SELECT quantity FROM books WHERE id = 14001'))[0].quantity, 10)
})
