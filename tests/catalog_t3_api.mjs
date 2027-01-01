import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const API_HOST = process.env.TEST_API_HOST || 'http://127.0.0.1:8000'
const ADMIN_LOGIN = process.env.TEST_ADMIN_LOGIN || 'admin001'
const READER_LOGIN = process.env.TEST_READER_LOGIN || 'an@example.com'
const PASSWORD = process.env.TEST_PASSWORD || 'Library24!'
const PHP_BIN = process.env.PHP_BIN || 'php'
const PHP_PREFIX_ARGS = process.env.PHP_PREFIX_ARGS ? JSON.parse(process.env.PHP_PREFIX_ARGS) : []
const COVER_DIR = path.resolve(process.cwd(), 'final-api/web/cover')

// PNG 1x1 hợp lệ tối giản.
const VALID_PNG_BYTES = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360f8cf000000050101269963910000000049454e44ae426082',
  'hex',
)

const createdCategoryIds = []
const createdBookIds = []
const createdLoanIds = []
const createdCoverFiles = []

function runDbHelper(args) {
  const fullArgs = [...PHP_PREFIX_ARGS, 'tests/catalog_t3_db.php', ...args]
  return execFileSync(PHP_BIN, fullArgs, { encoding: 'utf8' }).trim()
}

async function signIn(login) {
  const res = await fetch(`${API_HOST}/api/auth/session.php`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ login, password: PASSWORD }),
  })
  assert.equal(res.status, 200, `Đăng nhập ${login} thất bại`)
  const cookie = res.headers.get('set-cookie')?.split(';')[0]
  assert.ok(cookie, 'Thiếu cookie phiên')
  return cookie
}

async function apiJson(urlPath, { method = 'GET', cookie = null, body = undefined } = {}) {
  const headers = {}
  if (cookie) headers.cookie = cookie
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const res = await fetch(`${API_HOST}${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  const json = await res.json()
  return { status: res.status, json }
}

async function uploadCover(cookie, filename, bytes, mimeType, { validateOnly = false } = {}) {
  const form = new FormData()
  form.append('cover', new Blob([bytes], { type: mimeType }), filename)
  const headers = {}
  if (cookie) headers.cookie = cookie
  const query = validateOnly ? '?validate_only=1' : ''
  const res = await fetch(`${API_HOST}/api/books/cover.php${query}`, {
    method: 'POST',
    headers,
    body: form,
  })
  const json = await res.json()
  return { status: res.status, json }
}

try {
  // 1. Kiểm tra phân quyền: khách (401) và bạn đọc (403)
  const readerCookie = await signIn(READER_LOGIN)
  const guardedCalls = [
    ['/api/categories/index.php?id=1', 'GET'],
    ['/api/categories/index.php?all=1', 'GET'],
    ['/api/categories/index.php?id=1', 'PUT', { code: 'IT01', name: 'Test', sort_order: 1 }],
    ['/api/books/index.php', 'GET'],
    ['/api/books/index.php', 'POST', { category_id: 1, name: 'Test', author: 'A', quantity: 1 }],
  ]
  for (const [urlPath, method, body] of guardedCalls) {
    const guestRes = await apiJson(urlPath, { method, body })
    assert.equal(guestRes.status, 401, `Khách phải bị 401 ở ${method} ${urlPath}`)
    const readerRes = await apiJson(urlPath, { method, cookie: readerCookie, body })
    assert.equal(readerRes.status, 403, `Bạn đọc phải bị 403 ở ${method} ${urlPath}`)
  }
  assert.equal((await uploadCover(null, 'a.png', VALID_PNG_BYTES, 'image/png')).status, 401)
  assert.equal((await uploadCover(readerCookie, 'a.png', VALID_PNG_BYTES, 'image/png')).status, 403)

  const adminCookie = await signIn(ADMIN_LOGIN)

  // 2. No4: Thể loại > Nạp chi tiết, kiểm tra trùng và cập nhật
  const optionsRes = await apiJson('/api/categories/index.php?all=1', { cookie: adminCookie })
  assert.equal(optionsRes.status, 200)
  assert.ok(optionsRes.json.data.items.length >= 15)
  for (let i = 1; i < optionsRes.json.data.items.length; i++) {
    assert.ok(optionsRes.json.data.items[i - 1].sort_order <= optionsRes.json.data.items[i].sort_order)
  }

  const suffix = String(Date.now()).slice(-4)
  const tempCode = `T3C${suffix}`
  const tempName = `Thể loại thử ${suffix}`
  const createdCatRes = await apiJson('/api/categories/index.php', {
    method: 'POST',
    cookie: adminCookie,
    body: { code: tempCode, name: tempName, sort_order: 880 },
  })
  assert.equal(createdCatRes.status, 201)
  const catId = createdCatRes.json.data.id
  createdCategoryIds.push(catId)

  const detailRes = await apiJson(`/api/categories/index.php?id=${catId}`, { cookie: adminCookie })
  assert.equal(detailRes.status, 200)
  assert.equal(detailRes.json.data.code, tempCode)
  assert.equal(detailRes.json.data.name, tempName)
  assert.equal(detailRes.json.data.sort_order, 880)

  assert.equal(
    (await apiJson('/api/categories/index.php?id=999999', { cookie: adminCookie })).status,
    404,
  )

  // Giữ nguyên mã & tên của chính bản ghi đang sửa -> hợp lệ
  const sameVal = await apiJson(`/api/categories/index.php?id=${catId}&validate_only=1`, {
    method: 'PUT',
    cookie: adminCookie,
    body: { code: tempCode, name: tempName, sort_order: 881 },
  })
  assert.equal(sameVal.status, 200)
  assert.equal(sameVal.json.data.sort_order, 881)

  // Trùng mã hoặc tên với bản ghi khác -> 422 đúng câu lỗi đặc tả
  const dupCat = await apiJson(`/api/categories/index.php?id=${catId}&validate_only=1`, {
    method: 'PUT',
    cookie: adminCookie,
    body: { code: 'IT01', name: 'công nghệ thông tin', sort_order: 882 },
  })
  assert.equal(dupCat.status, 422)
  assert.equal(dupCat.json.errors.code, 'Mã thể loại đã tồn tại.')
  assert.equal(dupCat.json.errors.name, 'Tên thể loại đã tồn tại.')

  // Cập nhật thành công và đọc lại
  const updatedCode = `T3U${suffix}`
  const updatedName = `Thể loại đã sửa ${suffix}`
  const updateRes = await apiJson(`/api/categories/index.php?id=${catId}`, {
    method: 'PUT',
    cookie: adminCookie,
    body: { code: updatedCode, name: updatedName, sort_order: 885 },
  })
  assert.equal(updateRes.status, 200)
  assert.equal(updateRes.json.message, 'Bạn đã cập nhật thành công thể loại.')
  const detailAfter = await apiJson(`/api/categories/index.php?id=${catId}`, { cookie: adminCookie })
  assert.equal(detailAfter.json.data.code, updatedCode)
  assert.equal(detailAfter.json.data.name, updatedName)
  assert.equal(detailAfter.json.data.sort_order, 885)

  // Xóa thể loại đang có sách phải trả 409 đúng câu đặc tả No2
  const deleteLocked = await apiJson('/api/categories/index.php?id=1', {
    method: 'DELETE',
    cookie: adminCookie,
  })
  assert.equal(deleteLocked.status, 409)
  assert.equal(deleteLocked.json.message, 'Thể loại đang có sách, không thể xóa.')

  // 3. No6: Kiểm tra validate, chuẩn hóa ISBN & upload ảnh bìa
  const invalidBook = await apiJson('/api/books/index.php?validate_only=1', {
    method: 'POST',
    cookie: adminCookie,
    body: {
      category_id: '',
      isbn: '12345',
      name: '',
      author: '',
      publisher: 'P'.repeat(101),
      publish_year: '1899',
      shelf: 'S'.repeat(21),
      quantity: '0',
      cover: '../secret.png',
      description: 'D'.repeat(2001),
    },
  })
  assert.equal(invalidBook.status, 422)
  assert.equal(invalidBook.json.errors.category_id, 'Hãy chọn thể loại.')
  assert.equal(invalidBook.json.errors.isbn, 'ISBN phải gồm 10 hoặc 13 chữ số.')
  assert.equal(invalidBook.json.errors.name, 'Hãy nhập tên sách.')
  assert.equal(invalidBook.json.errors.author, 'Hãy nhập tác giả.')
  assert.equal(invalidBook.json.errors.publisher, 'Không nhập quá 100 ký tự.')
  assert.equal(invalidBook.json.errors.publish_year, 'Năm xuất bản không hợp lệ.')
  assert.equal(invalidBook.json.errors.shelf, 'Không nhập quá 20 ký tự.')
  assert.equal(invalidBook.json.errors.quantity, 'Số lượng phải là số nguyên từ 1 đến 999.')
  assert.equal(invalidBook.json.errors.cover, 'Ảnh bìa phải là jpg, jpeg, png và không quá 2MB.')
  assert.equal(invalidBook.json.errors.description, 'Không nhập quá 2000 ký tự.')

  // ISBN trùng (dù có gạch ngang) và số lượng > 999 / năm tương lai
  const dupIsbnBook = await apiJson('/api/books/index.php?validate_only=1', {
    method: 'POST',
    cookie: adminCookie,
    body: {
      category_id: 999999,
      isbn: '978-604-323-6501',
      name: 'Trùng ISBN',
      author: 'Tác giả',
      publish_year: String(new Date().getFullYear() + 1),
      quantity: '1000',
    },
  })
  assert.equal(dupIsbnBook.status, 422)
  assert.equal(dupIsbnBook.json.errors.category_id, 'Thể loại không hợp lệ.')
  assert.equal(dupIsbnBook.json.errors.isbn, 'ISBN đã tồn tại.')
  assert.equal(dupIsbnBook.json.errors.publish_year, 'Năm xuất bản không hợp lệ.')
  assert.equal(dupIsbnBook.json.errors.quantity, 'Số lượng phải là số nguyên từ 1 đến 999.')

  // Upload ảnh bìa sai định dạng / giả mạo MIME / quá 2MB
  const fakeJpg = await uploadCover(adminCookie, 'fake.jpg', Buffer.from('not an image'), 'image/jpeg')
  assert.equal(fakeJpg.status, 422)
  assert.equal(fakeJpg.json.errors.cover, 'Ảnh bìa phải là jpg, jpeg, png và không quá 2MB.')

  const webpFile = await uploadCover(adminCookie, 'img.webp', VALID_PNG_BYTES, 'image/webp')
  assert.equal(webpFile.status, 422)

  const hugePng = await uploadCover(
    adminCookie,
    'huge.png',
    Buffer.concat([VALID_PNG_BYTES, Buffer.alloc(2 * 1024 * 1024 + 64)]),
    'image/png',
  )
  assert.equal(hugePng.status, 422)

  // Validate ảnh bìa ở Bước 1 (validate_only=1) không tạo file rác trên đĩa
  const filesBeforeValidate = fs.readdirSync(COVER_DIR)
  const validOnlyPng = await uploadCover(adminCookie, 'check.png', VALID_PNG_BYTES, 'image/png', {
    validateOnly: true,
  })
  assert.equal(validOnlyPng.status, 200)
  assert.equal(validOnlyPng.json.data.valid, true)
  assert.deepEqual(fs.readdirSync(COVER_DIR), filesBeforeValidate)
  const invalidOnlyFake = await uploadCover(
    adminCookie,
    'fake.jpg',
    Buffer.from('not an image'),
    'image/jpeg',
    { validateOnly: true },
  )
  assert.equal(invalidOnlyFake.status, 422)

  // Upload ảnh PNG hợp lệ và kiểm tra xóa ảnh tạm chưa dùng
  const orphanUpload = await uploadCover(adminCookie, 'orphan.png', VALID_PNG_BYTES, 'image/png')
  assert.equal(orphanUpload.status, 201)
  assert.ok(fs.existsSync(path.join(COVER_DIR, orphanUpload.json.data.filename)))
  const deleteOrphan = await apiJson(
    `/api/books/cover.php?filename=${encodeURIComponent(orphanUpload.json.data.filename)}`,
    { method: 'DELETE', cookie: adminCookie },
  )
  assert.equal(deleteOrphan.status, 200)
  assert.equal(fs.existsSync(path.join(COVER_DIR, orphanUpload.json.data.filename)), false)

  // Upload ảnh PNG hợp lệ để gắn vào sách
  const uploaded = await uploadCover(adminCookie, 'demo-cover.png', VALID_PNG_BYTES, 'image/png')
  assert.equal(uploaded.status, 201)
  assert.match(uploaded.json.data.filename, /^cover_[a-f0-9]+\.png$/)
  createdCoverFiles.push(uploaded.json.data.filename)
  const coverStatic = await fetch(`${API_HOST}${uploaded.json.data.url}`)
  assert.equal(coverStatic.status, 200)

  // Hai sách cùng để trống ISBN -> lưu NULL không bị lỗi UNIQUE
  for (const idx of [1, 2]) {
    const emptyIsbnRes = await apiJson('/api/books/index.php', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        category_id: catId,
        isbn: '',
        name: `Sách không ISBN ${idx} ${suffix}`,
        author: 'Tác giả trống ISBN',
        quantity: 2,
      },
    })
    assert.equal(emptyIsbnRes.status, 201)
    assert.equal(emptyIsbnRes.json.data.isbn, null)
    createdBookIds.push(emptyIsbnRes.json.data.id)
  }

  // ISBN 10 chữ số có gạch ngang
  const isbn10Raw = `0-306-${suffix}5-2`
  const isbn10Normalized = isbn10Raw.replace(/-/g, '')
  const book10Res = await apiJson('/api/books/index.php', {
    method: 'POST',
    cookie: adminCookie,
    body: {
      category_id: catId,
      isbn: isbn10Raw,
      name: `Sách ISBN 10 ${suffix}`,
      author: 'Tác giả 10',
      quantity: 3,
    },
  })
  assert.equal(book10Res.status, 201)
  assert.equal(book10Res.json.data.isbn, isbn10Normalized)
  createdBookIds.push(book10Res.json.data.id)

  // Thêm sách 1 cuốn với ISBN 13 chữ số có gạch ngang + ảnh bìa + NXB
  const isbn13Raw = `978-604-99-${suffix}1`
  const isbn13Normalized = isbn13Raw.replace(/-/g, '')
  const singleBookRes = await apiJson('/api/books/index.php', {
    method: 'POST',
    cookie: adminCookie,
    body: {
      category_id: catId,
      isbn: isbn13Raw,
      name: `Sách 1 cuốn T3 ${suffix}`,
      author: `Tác giả đặc biệt ${suffix}`,
      publisher: `NXB Kiểm Thử ${suffix}`,
      publish_year: 2025,
      shelf: 'Z9-01',
      quantity: 1,
      cover: uploaded.json.data.filename,
      description: 'Mô tả sách 1 cuốn cho demo T3.',
    },
  })
  assert.equal(singleBookRes.status, 201)
  assert.equal(singleBookRes.json.message, 'Bạn đã đăng ký thành công sách.')
  assert.equal(singleBookRes.json.data.isbn, isbn13Normalized)
  assert.equal(singleBookRes.json.data.quantity, 1)
  assert.equal(singleBookRes.json.data.borrowed_count, 0)
  assert.equal(singleBookRes.json.data.available_count, 1)
  assert.equal(singleBookRes.json.data.status, 'available')
  const singleBookId = singleBookRes.json.data.id
  createdBookIds.push(singleBookId)

  // Không cho gán trùng ảnh bìa của sách này sang sách khác và không cho xóa ảnh đang dùng
  const reusedCoverRes = await apiJson('/api/books/index.php?validate_only=1', {
    method: 'POST',
    cookie: adminCookie,
    body: {
      category_id: catId,
      name: 'Sách dùng trùng ảnh bìa',
      author: 'Tác giả',
      quantity: 1,
      cover: uploaded.json.data.filename,
    },
  })
  assert.equal(reusedCoverRes.status, 422)
  assert.equal(reusedCoverRes.json.errors.cover, 'Ảnh bìa đã được sử dụng cho đầu sách khác.')

  const deleteUsedCover = await apiJson(
    `/api/books/cover.php?filename=${encodeURIComponent(uploaded.json.data.filename)}`,
    { method: 'DELETE', cookie: adminCookie },
  )
  assert.equal(deleteUsedCover.status, 409)

  // 4. No5: Tìm kiếm theo thể loại, từ khóa (tên, tác giả, ISBN có gạch ngang, NXB, wildcard), phân trang
  for (const kw of [
    `Sách 1 cuốn T3 ${suffix}`,
    `Tác giả đặc biệt ${suffix}`,
    isbn13Raw,
    `NXB Kiểm Thử ${suffix}`,
  ]) {
    const found = await apiJson(
      `/api/books/index.php?category_id=${catId}&q=${encodeURIComponent(kw)}&status=available`,
      { cookie: adminCookie },
    )
    assert.equal(found.status, 200)
    assert.equal(found.json.data.total, 1, `Không tìm thấy sách với từ khóa "${kw}"`)
    assert.equal(found.json.data.items[0].id, singleBookId)
  }

  // Wildcard SQL phải được escape
  const wildcard = await apiJson('/api/books/index.php?q=%25%25%25', { cookie: adminCookie })
  assert.equal(wildcard.status, 200)
  assert.equal(wildcard.json.data.total, 0)

  // Bộ lọc status sai -> 422; chọn cả 2 -> tất cả
  assert.equal(
    (await apiJson('/api/books/index.php?status=unknown', { cookie: adminCookie })).status,
    422,
  )
  const bothStatuses = await apiJson(
    `/api/books/index.php?category_id=${catId}&status=available,out_of_stock&limit=10`,
    { cookie: adminCookie },
  )
  assert.equal(bothStatuses.status, 200)
  assert.equal(bothStatuses.json.data.total, 4)

  // Kiểm tra phân trang mặc định 10 và 20
  const page1 = await apiJson('/api/books/index.php?page=1&limit=10', { cookie: adminCookie })
  assert.equal(page1.status, 200)
  assert.equal(page1.json.data.items.length, 10)
  assert.ok(page1.json.data.total >= 16)
  assert.ok(page1.json.data.total_pages >= 2)

  // 5. Kịch bản liên thông No11: chèn phiếu QUÁ HẠN CHƯA TRẢ cho sách 1 cuốn
  // Phải được tính vào borrowed_count -> available_count = 0 -> status = out_of_stock
  const loanId = Number(runDbHelper(['insert-loan', String(singleBookId), '13001', '2026-01-01', '2026-01-15']))
  assert.ok(loanId > 0)
  createdLoanIds.push(loanId)

  const afterLoanOut = await apiJson(
    `/api/books/index.php?category_id=${catId}&q=${encodeURIComponent(isbn13Normalized)}&status=out_of_stock`,
    { cookie: adminCookie },
  )
  assert.equal(afterLoanOut.status, 200)
  assert.equal(afterLoanOut.json.data.total, 1)
  assert.equal(afterLoanOut.json.data.items[0].quantity, 1)
  assert.equal(afterLoanOut.json.data.items[0].borrowed_count, 1)
  assert.equal(afterLoanOut.json.data.items[0].available_count, 0)
  assert.equal(afterLoanOut.json.data.items[0].status, 'out_of_stock')

  const afterLoanAvail = await apiJson(
    `/api/books/index.php?category_id=${catId}&q=${encodeURIComponent(isbn13Normalized)}&status=available`,
    { cookie: adminCookie },
  )
  assert.equal(afterLoanAvail.status, 200)
  assert.equal(afterLoanAvail.json.data.total, 0)

  console.log('Đạt toàn bộ kiểm thử API T3 (No4, No5, No6, phân quyền 401/403, ảnh bìa và tồn kho quá hạn).')
} finally {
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
}
