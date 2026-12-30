// Phần dùng chung của loan_api.mjs và loan_concurrency.mjs.
// Biến môi trường: DB_NAME (bắt buộc, kết thúc bằng _test), PHP_BIN (mặc định "php"),
// APP_ROOT (thư mục chứa final-api cần thử, mặc định là repo này).
import { spawn } from 'node:child_process'
import path from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'

const repo = fileURLToPath(new URL('..', import.meta.url))
const php = process.env.PHP_BIN || 'php'
const appRoot = process.env.APP_ROOT || repo
export const fixtures = path.join(repo, 'database/tests/no11/fixtures.sql')
export const password = 'Library24!' // Mật khẩu demo trong database/seed_auth.sql.

if (!process.env.DB_NAME?.endsWith('_test')) {
  console.error('Dừng: DB_NAME phải là database thử (kết thúc bằng _test).')
  process.exit(2)
}

// Ngày theo giờ Việt Nam, giống máy chủ.
export const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
export const addDays = (date, days) =>
  new Date(Date.parse(date) + days * 86400e3).toISOString().slice(0, 10)

export function openDb() {
  const child = spawn(php, [path.join(repo, 'tests/loan_db.php')], { stdio: ['pipe', 'pipe', 'inherit'] })
  const waiting = []
  createInterface({ input: child.stdout }).on('line', line => waiting.shift()?.(JSON.parse(line)))
  async function send(command) {
    const reply = await new Promise(resolve => {
      waiting.push(resolve)
      child.stdin.write(JSON.stringify(command) + '\n')
    })
    if (!reply.ok) throw Object.assign(new Error(reply.message), { sqlCode: reply.code })
    return reply.rows
  }
  return {
    query: (sql, params = []) => send({ op: 'query', sql, params }),
    exec: sql => send({ op: 'exec', sql }),
    script: file => send({ op: 'script', file }),
    close: () => child.stdin.end(),
  }
}

// Xóa phiếu của bạn đọc thử No11 rồi nạp lại dữ liệu; không đụng dữ liệu khác.
export async function resetData(db) {
  await db.exec('DELETE FROM book_transactions WHERE user_id BETWEEN 14001 AND 14010')
  await db.script(fixtures)
}

export const snapshot = async db => ({
  loans: await db.query('SELECT * FROM book_transactions ORDER BY id'),
  books: await db.query('SELECT id, quantity FROM books ORDER BY id'),
})

export async function startServer(port) {
  const base = `http://127.0.0.1:${port}/api`
  const reachable = () => fetch(base + '/auth/session.php').then(() => true, () => false)
  if (await reachable()) throw new Error(`Cổng ${port} đang có chương trình khác dùng.`)

  const child = spawn(php, ['-S', `127.0.0.1:${port}`, '-t', path.join(appRoot, 'final-api')], {
    stdio: ['ignore', 'ignore', 'pipe'],
  })
  let log = ''
  child.stderr.on('data', chunk => { log += chunk })
  for (let attempt = 0; !(await reachable()); attempt++) {
    if (attempt > 50 || child.exitCode !== null) throw new Error('Không chạy được PHP:\n' + log)
    await new Promise(resolve => setTimeout(resolve, 100))
  }

  async function call(url, { cookie, method = 'GET', body, headers = {} } = {}) {
    const response = await fetch(base + url, {
      method,
      headers: {
        ...(cookie && { cookie }),
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...headers,
      },
      body: body === undefined || typeof body === 'string' ? body : JSON.stringify(body),
    })
    const text = await response.text()
    return {
      status: response.status,
      headers: response.headers,
      text,
      body: text.startsWith('{') ? JSON.parse(text) : null,
    }
  }

  async function signIn(login) {
    const response = await call('/auth/session.php', { method: 'POST', body: { login, password } })
    if (response.status !== 200) throw new Error(`Đăng nhập ${login} thất bại: ${response.text}`)
    return response.headers.get('set-cookie').split(';')[0]
  }

  return { call, signIn, log: () => log, stop: () => child.kill() }
}
