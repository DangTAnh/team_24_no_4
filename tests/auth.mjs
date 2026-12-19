import assert from 'node:assert/strict'

const base = 'http://127.0.0.1:8000/api'
const session = base + '/auth/session.php'
const categories = base + '/categories/index.php'

function signIn(body) {
  return fetch(session, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

assert.equal((await fetch(categories)).status, 401)
assert.equal((await signIn({ role: 'admin' })).status, 422)
assert.equal((await signIn({ login: 'admin001', password: 'incorrect' })).status, 401)

const empty = await signIn({ login: '   ', password: '' })
assert.equal(empty.status, 422)
assert.deepEqual((await empty.json()).errors, {
  login: 'Hãy nhập login id',
  password: 'Hãy nhập password',
})

const short = await signIn({ login: 'abc', password: '12345' })
assert.equal(short.status, 422)
assert.deepEqual((await short.json()).errors, {
  login: 'Hãy nhập login id tối thiểu 4 ký tự',
  password: 'Hãy nhập mật khẩu tối thiểu 6 ký tự',
})

const password = 'Library24!'
for (const login of ['locked@example.com', 'pending@example.com']) {
  assert.equal((await signIn({ login, password })).status, 403)
}

for (const [login, role] of [['admin001', 'admin'], ['an@example.com', 'user']]) {
  const response = await signIn({ login, password })
  assert.equal(response.status, 200)
  const cookie = response.headers.get('set-cookie').split(';')[0]
  const headers = { cookie }
  const { data } = await (await fetch(session, { headers })).json()
  assert.equal(data.user.role, role)
  assert.equal('password' in data.user, false)
  assert.equal((await fetch(categories, { headers })).status, role === 'admin' ? 200 : 403)
  assert.equal((await fetch(session, { method: 'DELETE', headers })).status, 200)
  assert.equal((await fetch(categories, { headers })).status, 401)
}

console.log('Đăng nhập, phân quyền và đăng xuất đạt yêu cầu T2.')
