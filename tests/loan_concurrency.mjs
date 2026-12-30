// Kiểm thử lập phiếu đồng thời (No11): hai PHP server, hai thủ thư, hai phiên độc lập.
// Chạy: đặt DB_NAME=library_no11_test rồi: node tests/loan_concurrency.mjs
// ROUNDS đặt số vòng mỗi kịch bản (mặc định 20). Cần quyền đọc information_schema.INNODB_TRX.
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { addDays, openDb, resetData, snapshot, startServer, today } from './loan_support.mjs'

const rounds = Number(process.env.ROUNDS || 20)
const url = '/loans/create.php'
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
let db, servers, admins

before(async () => {
  db = openDb()
  await resetData(db)
  servers = [await startServer(8011), await startServer(8012)]
  admins = [await servers[0].signIn('admin_no11'), await servers[1].signIn('admin_no11_b')]
})
after(async () => {
  servers?.forEach(server => server.stop())
  if (db) {
    await resetData(db)
    db.close()
  }
})

const body = (user_id, book_id) => ({ user_id, book_id, return_plan_date: addDays(today, 7) })
const send = (index, [userId, bookId]) =>
  servers[index].call(url, { method: 'POST', cookie: admins[index], body: body(userId, bookId) })

const openCount = async (column, id) => Number((await db.query(
  `SELECT COUNT(*) AS n FROM book_transactions WHERE return_actual_date IS NULL AND ${column} = ?`, [id]))[0].n)

/** Chờ đến khi đủ số giao dịch đang đứng chờ khóa. */
async function waitForBlocked(expected) {
  for (let attempt = 0; attempt < 15; attempt++) {
    // MariaDB chỉ làm mới bảng này nếu lần đọc trước đã quá 0,1 giây.
    await sleep(150)
    const [{ n }] = await db.query("SELECT COUNT(*) AS n FROM information_schema.INNODB_TRX WHERE trx_state = 'LOCK WAIT'")
    if (Number(n) === expected) return true
  }
  return false
}

const scenarios = [
  {
    name: 'Hai bạn đọc, cuốn cuối cùng',
    requests: [[14001, 14002], [14002, 14002]],
    gate: 'SELECT id FROM books WHERE id = 14002 FOR UPDATE',
    errors: { book_id: 'Sách đã được mượn hết.' },
    async verify() {
      assert.equal(await openCount('book_id', 14002), 2) // quantity = 2, còn lại đúng 0
    },
  },
  {
    name: 'Một bạn đọc còn một lượt, hai đầu sách',
    requests: [[14006, 14001], [14006, 14002]],
    gate: 'SELECT id FROM users WHERE id = 14006 FOR UPDATE',
    errors: { user_id: 'Bạn đọc đã mượn đủ 5 cuốn.' },
    async verify() {
      assert.equal(await openCount('user_id', 14006), 5)
    },
  },
  {
    name: 'Cùng bạn đọc, cùng đầu sách còn nhiều cuốn',
    requests: [[14001, 14001], [14001, 14001]],
    gate: 'SELECT id FROM users WHERE id = 14001 FOR UPDATE',
    errors: { book_id: 'Bạn đọc đang mượn sách này.' },
    async verify() {
      assert.equal(await openCount('user_id', 14001), 1)
    },
  },
]

/** Một vòng: hai request cùng lúc; đúng một phiếu, request còn lại bị từ chối đúng lý do. */
async function round(scenario, gated) {
  await resetData(db)
  const start = await snapshot(db)
  let responses
  if (gated) {
    // Giữ khóa để cả hai request cùng nằm trong giao dịch rồi mới thả.
    await db.exec('BEGIN')
    let pending
    try {
      await db.query(scenario.gate)
      pending = scenario.requests.map((request, index) => send(index, request))
      assert.ok(await waitForBlocked(2), 'không thấy hai giao dịch cùng chờ khóa')
    } finally {
      await db.exec('ROLLBACK')
      responses = pending && await Promise.all(pending)
    }
  } else {
    responses = await Promise.all(scenario.requests.map((request, index) => send(index, request)))
  }

  const detail = responses.map(response => response.text).join('\n')
  assert.deepEqual(responses.map(response => response.status).sort(), [201, 422], detail)
  assert.deepEqual(responses.find(response => response.status === 422).body.errors, scenario.errors)
  const added = (await snapshot(db)).loans.length - start.loans.length
  assert.equal(added, 1, `số phiếu mới: ${added}`)
  await scenario.verify()
  return responses.findIndex(response => response.status === 201)
}

for (const scenario of scenarios) {
  for (const gated of [true, false]) {
    const mode = gated ? 'giữ khóa cho hai request cùng chờ' : 'gửi cùng lúc, không giữ khóa'
    test(`${scenario.name} (${mode}): ${rounds} vòng`, async t => {
      const wins = [0, 0]
      for (let index = 0; index < rounds; index++) {
        wins[await round(scenario, gated)]++
      }
      t.diagnostic(`${rounds}/${rounds} vòng đúng 1 phiếu; thủ thư A thắng ${wins[0]}, thủ thư B thắng ${wins[1]}`)
    })
  }
}

test('chờ khóa quá hạn trả 409 để thử lại, không ghi phiếu', async () => {
  await resetData(db)
  const start = await snapshot(db)
  await db.exec('BEGIN')
  let response
  const started = Date.now()
  try {
    await db.query('SELECT id FROM books WHERE id = 14001 FOR UPDATE')
    response = await send(0, [14001, 14001])
  } finally {
    await db.exec('ROLLBACK')
  }
  assert.equal(response.status, 409, response.text)
  assert.equal(response.body.message, 'Dữ liệu đang được xử lý ở nơi khác. Vui lòng thử lại.')
  assert.ok(Date.now() - started >= 4000)
  assert.doesNotMatch(response.text, /SQL|1205|Lock wait/i)
  assert.deepEqual(await snapshot(db), start)
  assert.equal((await send(0, [14001, 14001])).status, 201)
})

test('deadlock trả 409 để thử lại, không ghi phiếu', async () => {
  await resetData(db)
  const start = await snapshot(db)
  await db.exec('BEGIN')
  let pending
  const started = Date.now()
  try {
    // Sửa nhiều dòng để InnoDB chọn giao dịch của API (nhẹ hơn) làm nạn nhân.
    await db.exec('UPDATE books SET quantity = quantity + 1 WHERE id BETWEEN 14011 AND 14020')
    await db.query('SELECT id FROM books WHERE id = 14001 FOR UPDATE')
    pending = send(0, [14001, 14001])
    assert.ok(await waitForBlocked(1))
    await db.query('SELECT id FROM users WHERE id = 14001 FOR UPDATE')
  } finally {
    await db.exec('ROLLBACK')
  }
  const response = await pending
  assert.equal(response.status, 409, response.text)
  assert.ok(Date.now() - started < 4500, 'phải do deadlock, không phải hết thời gian chờ')
  assert.match(servers[0].log(), /1213 Deadlock/)
  assert.doesNotMatch(response.text, /SQL|1213|Deadlock/i)
  assert.deepEqual(await snapshot(db), start)
  assert.equal((await send(0, [14001, 14001])).status, 201)
})
