<script setup>
// No11 – Lập phiếu mượn: nhập thông tin, xác nhận, hoàn tất.
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { confirmLoan, createLoan, getLoanReader, searchLoanOptions } from '../services/loans'

const DEBOUNCE_MS = 300
const NOTE_MAX = 500

const step = ref('input') // 'input' | 'confirm' | 'done'
const busy = ref('') // '' | 'confirm' | 'save'
const refreshing = ref(false)
const message = ref('')
const errors = ref({})
const borrowedDate = ref('')
const reader = ref(null)
const book = ref(null)
const dueDate = ref('')
const note = ref('')
const preview = ref(null) // dữ liệu API xác nhận trả về, kèm đúng nội dung sẽ lưu
const result = ref(null)
let alive = true
let confirmRequest

/** Ô tìm kiếm có debounce; chỉ kết quả của lần gọi mới nhất được dùng. */
function useLookup(action) {
  const state = reactive({ keyword: '', items: [], total: 0, loading: false, error: '' })
  let timer
  let current
  let requested

  async function load(force = false) {
    clearTimeout(timer)
    const q = state.keyword.trim()
    if (!force && q === requested) return
    current?.abort()
    const controller = new AbortController()
    current = controller
    requested = q
    state.loading = true
    state.error = ''
    try {
      const data = await searchLoanOptions(action, q, controller.signal)
      if (current !== controller) return
      state.items = data.items
      state.total = data.total
      borrowedDate.value = data.borrowed_date
    } catch (failure) {
      if (current !== controller) return
      requested = undefined
      state.items = []
      state.total = 0
      state.error = describe(failure)
    } finally {
      if (current === controller) state.loading = false
    }
  }

  function type() {
    clearTimeout(timer)
    timer = setTimeout(load, DEBOUNCE_MS)
  }

  function stop() {
    clearTimeout(timer)
    current?.abort()
    current = undefined
  }

  return { state, load, type, stop }
}

const readers = useLookup('readers')
const books = useLookup('books')

// Lựa chọn hiện tại vẫn nằm trong danh sách khi từ khóa mới không chứa nó.
const withSelected = (items, selected) =>
  !selected || items.some(item => item.id === selected.id) ? items : [selected, ...items]
const readerOptions = computed(() => withSelected(readers.state.items, reader.value))
const bookOptions = computed(() => withSelected(books.state.items, book.value))

const readerLabel = item => `${item.user_code || 'Chưa cấp mã'} – ${item.name} (${item.type_label})`
const bookLabel = item => `${item.name || 'Chưa có tên sách'} – ${item.author || 'Chưa rõ tác giả'}`

function readerSummary(item) {
  const limit = item.max_books === null ? '' : ` / ${item.max_books}`
  const overdue = item.overdue_count ? `${item.overdue_count} sách quá hạn` : 'không có sách quá hạn'
  return `${item.type_label} · đang mượn ${item.open_count}${limit} cuốn · ${overdue}`
}

const bookSummary = item =>
  `Kệ ${item.shelf || 'chưa ghi'} · còn ${item.available} / ${item.quantity} cuốn`
  + (item.isbn ? ` · ISBN ${item.isbn}` : '')

// Cảnh báo sớm theo số liệu server; việc từ chối vẫn do API quyết định.
const readerWarnings = computed(() => {
  const item = reader.value
  if (!item) return []
  const warnings = []
  if (item.max_books === null) warnings.push('Chưa có quy định mượn hợp lệ cho loại bạn đọc này.')
  if (item.overdue_count) warnings.push(`Bạn đọc đang có ${item.overdue_count} sách quá hạn, cần trả trước khi mượn thêm.`)
  if (item.max_books !== null && item.open_count >= item.max_books) warnings.push(`Bạn đọc đã mượn đủ ${item.max_books} cuốn.`)
  return warnings
})

const addDays = (date, days) => new Date(Date.parse(date) + days * 86400000).toISOString().slice(0, 10)
const minDueDate = computed(() => (borrowedDate.value ? addDays(borrowedDate.value, 1) : undefined))
const maxDueDate = computed(() =>
  borrowedDate.value && reader.value?.loan_days
    ? addDays(borrowedDate.value, reader.value.loan_days)
    : undefined)
const noteLength = computed(() => [...note.value.trim()].length)

function describe(failure) {
  if ([401, 403, 409, 422].includes(failure.status)) return failure.message
  if (failure.status === undefined) return 'Không kết nối được máy chủ. Hãy kiểm tra mạng rồi thử lại.'
  return 'Máy chủ gặp lỗi. Vui lòng thử lại sau.'
}

function clearErrors(...fields) {
  message.value = ''
  errors.value = Object.fromEntries(Object.entries(errors.value).filter(([field]) => !fields.includes(field)))
}

function pickReader(id) {
  reader.value = readerOptions.value.find(item => item.id === Number(id)) ?? null
  dueDate.value = reader.value?.default_due_date ?? ''
  clearErrors('user_id', 'return_plan_date')
}

function pickBook(id) {
  book.value = bookOptions.value.find(item => item.id === Number(id)) ?? null
  clearErrors('book_id')
}

function validate() {
  const found = {}
  if (!reader.value) found.user_id = 'Hãy chọn bạn đọc.'
  if (!book.value) found.book_id = 'Hãy chọn sách.'
  if (!dueDate.value) found.return_plan_date = 'Hãy chọn hạn trả.'
  else if (dueDate.value <= borrowedDate.value) found.return_plan_date = 'Hạn trả phải sau ngày mượn.'
  else if (maxDueDate.value && dueDate.value > maxDueDate.value) {
    found.return_plan_date = `${reader.value.type_label} được mượn tối đa ${reader.value.loan_days} ngày.`
  }
  if (noteLength.value > NOTE_MAX) found.description = 'Không nhập quá 500 ký tự.'
  return found
}

/** Đọc lại một đầu sách qua tìm kiếm; null nghĩa là không còn được chọn. */
async function findAgain(action, item, keywords) {
  for (const keyword of keywords.filter(Boolean)) {
    const data = await searchLoanOptions(action, keyword.slice(0, 100))
    borrowedDate.value = data.borrowed_date
    const found = data.items.find(candidate => candidate.id === item.id)
    if (found) return found
  }
  return null
}

// Bạn đọc được đọc lại theo ID vì tìm theo mã, tên chỉ trả tối đa 20 kết quả.
const isGone = failure => [404, 422].includes(failure.status)
async function findReader(item) {
  const data = await getLoanReader(item.id)
  borrowedDate.value = data.borrowed_date
  return data.reader
}
const findBook = item => findAgain('books', item, [item.isbn, item.name])

/** Sau khi bị từ chối: tải lại số liệu, giữ những lựa chọn còn hợp lệ. */
async function refresh() {
  refreshing.value = true
  try {
    const [freshReader, freshBook] = await Promise.all([
      reader.value && findReader(reader.value).catch(failure => {
        if (isGone(failure)) return null
        throw failure
      }),
      book.value && findBook(book.value),
    ])
    if (!alive) return
    reader.value = freshReader
    book.value = freshBook
    if (!freshReader) dueDate.value = ''
  } catch {
    if (!alive) return
    reader.value = null
    book.value = null
    dueDate.value = ''
    message.value = 'Không tải lại được thông tin. Hãy chọn lại bạn đọc và sách.'
  }
  refreshing.value = false
  readers.load(true)
  books.load(true)
}

async function rejected(failure) {
  errors.value = failure.status === 422 ? failure.errors : {}
  message.value = describe(failure)
  if (failure.status === 422) await refresh()
}

async function toConfirm() {
  if (busy.value || refreshing.value) return
  message.value = ''
  errors.value = validate()
  if (Object.keys(errors.value).length) return
  const payload = {
    user_id: reader.value.id,
    book_id: book.value.id,
    return_plan_date: dueDate.value,
    description: note.value.trim(),
  }
  busy.value = 'confirm'
  confirmRequest = new AbortController()
  try {
    const data = await confirmLoan(payload, confirmRequest.signal)
    if (!alive) return
    preview.value = { ...data, payload }
    step.value = 'confirm'
  } catch (failure) {
    if (alive) await rejected(failure)
  } finally {
    busy.value = ''
  }
}

function edit() {
  message.value = ''
  step.value = 'input'
}

// Chỉ gửi POST khi thủ thư bấm nút; lỗi không rõ kết quả thì không tự gửi lại.
async function save() {
  if (busy.value) return
  busy.value = 'save'
  message.value = ''
  try {
    const data = await createLoan(preview.value.payload)
    if (!alive) return
    result.value = data
    step.value = 'done'
  } catch (failure) {
    if (!alive) return
    if (failure.status === 422) {
      step.value = 'input'
      await rejected(failure)
    } else if ([401, 403, 409].includes(failure.status)) {
      message.value = failure.message
    } else {
      message.value = 'Không rõ phiếu đã được lưu hay chưa. Hãy kiểm tra Lịch sử mượn trước khi bấm lưu lại.'
    }
  } finally {
    busy.value = ''
  }
}

/** Giữ bạn đọc, bỏ sách và ghi chú, đọc lại số liệu mới của bạn đọc. */
async function lendAgain() {
  const previous = result.value.reader
  step.value = 'input'
  message.value = ''
  errors.value = {}
  preview.value = null
  result.value = null
  book.value = null
  note.value = ''
  dueDate.value = ''
  reader.value = previous
  readers.state.keyword = ''
  books.state.keyword = ''
  refreshing.value = true
  let fresh = null
  let reason = 'Không tải lại được thông tin bạn đọc.'
  try {
    fresh = await findReader(previous)
  } catch (failure) {
    // Không dùng số liệu cũ; nói rõ lý do khi server cho biết.
    if (isGone(failure)) reason = failure.message
  }
  if (!alive) return
  reader.value = fresh
  dueDate.value = fresh?.default_due_date ?? ''
  if (!fresh) message.value = `${reason} Hãy chọn lại.`
  refreshing.value = false
  readers.load(true)
  books.load(true)
}

onMounted(() => {
  readers.load()
  books.load()
})

onBeforeUnmount(() => {
  alive = false
  confirmRequest?.abort()
  readers.stop()
  books.stop()
})
</script>

<template>
  <section class="card loan-create">
    <h2>Mượn sách</h2>
    <div class="stepper" aria-label="Các bước lập phiếu mượn">
      <div class="step-item" :class="{ active: step === 'input', done: step !== 'input' }">1. Nhập thông tin</div>
      <div class="step-item" :class="{ active: step === 'confirm', done: step === 'done' }">2. Xác nhận thông tin</div>
      <div class="step-item" :class="{ active: step === 'done', done: step === 'done' }">3. Hoàn tất</div>
    </div>

    <p v-if="message" class="alert alert-error" role="alert">{{ message }}</p>

    <form v-if="step === 'input'" novalidate @submit.prevent="toConfirm">
      <fieldset :disabled="busy !== '' || refreshing">
        <div class="form-group">
          <label for="reader">Bạn đọc <span class="required">*</span></label>
          <input v-model="readers.state.keyword" type="search" class="input lookup" maxlength="100"
            aria-label="Tìm bạn đọc" placeholder="Tìm theo mã, tên hoặc email"
            @input="readers.type" @keydown.enter.prevent="readers.load()" />
          <select id="reader" class="input" :class="{ 'has-error': errors.user_id }"
            :value="reader?.id ?? ''" @change="pickReader($event.target.value)">
            <option value="">-- Chọn --</option>
            <option v-for="item in readerOptions" :key="item.id" :value="item.id">{{ readerLabel(item) }}</option>
          </select>
          <p v-if="readers.state.loading" class="field-hint" role="status">Đang tìm bạn đọc…</p>
          <p v-else-if="readers.state.error" class="field-error" role="alert">
            {{ readers.state.error }}
            <button type="button" class="btn btn-sm" @click="readers.load(true)">Thử lại</button>
          </p>
          <p v-else-if="readers.state.total === 0" class="field-hint">Không tìm thấy bạn đọc phù hợp.</p>
          <p v-else-if="readers.state.total > readers.state.items.length" class="field-hint">
            Đang hiện {{ readers.state.items.length }} / {{ readers.state.total }} kết quả. Nhập từ khóa cụ thể hơn để thu hẹp.
          </p>
          <p v-if="reader && refreshing" class="info" role="status">Đang tải lại thông tin bạn đọc…</p>
          <template v-else-if="reader">
            <p id="reader-info" class="info">{{ readerSummary(reader) }}</p>
            <p v-for="warning in readerWarnings" :key="warning" class="warning">{{ warning }}</p>
          </template>
          <p v-if="errors.user_id" id="reader-error" class="field-error">{{ errors.user_id }}</p>
        </div>

        <div class="form-group">
          <label for="book">Sách <span class="required">*</span></label>
          <input v-model="books.state.keyword" type="search" class="input lookup" maxlength="100"
            aria-label="Tìm sách" placeholder="Tìm theo tên, ISBN hoặc tác giả"
            @input="books.type" @keydown.enter.prevent="books.load()" />
          <select id="book" class="input" :class="{ 'has-error': errors.book_id }"
            :value="book?.id ?? ''" @change="pickBook($event.target.value)">
            <option value="">-- Chọn --</option>
            <option v-for="item in bookOptions" :key="item.id" :value="item.id">
              {{ bookLabel(item) }} (còn {{ item.available }})
            </option>
          </select>
          <p v-if="books.state.loading" class="field-hint" role="status">Đang tìm sách…</p>
          <p v-else-if="books.state.error" class="field-error" role="alert">
            {{ books.state.error }}
            <button type="button" class="btn btn-sm" @click="books.load(true)">Thử lại</button>
          </p>
          <p v-else-if="books.state.total === 0" class="field-hint">Không tìm thấy sách còn trong kho phù hợp.</p>
          <p v-else-if="books.state.total > books.state.items.length" class="field-hint">
            Đang hiện {{ books.state.items.length }} / {{ books.state.total }} kết quả. Nhập từ khóa cụ thể hơn để thu hẹp.
          </p>
          <p v-if="book" id="book-info" class="info">{{ bookSummary(book) }}</p>
          <p v-if="errors.book_id" id="book-error" class="field-error">{{ errors.book_id }}</p>
        </div>

        <div class="form-group">
          <span class="label">Ngày mượn</span>
          <p id="borrowed-date" class="value">{{ borrowedDate || '—' }}</p>
        </div>

        <div class="form-group">
          <label for="due-date">Hạn trả <span class="required">*</span></label>
          <input id="due-date" v-model="dueDate" type="date" class="input date"
            :class="{ 'has-error': errors.return_plan_date }" :disabled="!reader"
            :min="minDueDate" :max="maxDueDate" @input="clearErrors('return_plan_date')" />
          <p v-if="errors.return_plan_date" id="due-date-error" class="field-error">{{ errors.return_plan_date }}</p>
          <p v-else-if="!reader" class="field-hint">Chọn bạn đọc để điền hạn trả mặc định.</p>
          <p v-else-if="maxDueDate" class="field-hint">Muộn nhất {{ maxDueDate }} ({{ reader.loan_days }} ngày).</p>
        </div>

        <div class="form-group">
          <label for="note">Ghi chú</label>
          <textarea id="note" v-model="note" class="input" rows="3"
            :class="{ 'has-error': errors.description || noteLength > NOTE_MAX }"
            @input="clearErrors('description')"></textarea>
          <p v-if="errors.description" id="note-error" class="field-error">{{ errors.description }}</p>
          <p class="field-hint">{{ noteLength }} / {{ NOTE_MAX }} ký tự</p>
        </div>

        <div class="actions">
          <button type="submit" class="btn btn-primary">
            {{ busy === 'confirm' ? 'Đang kiểm tra…' : 'Xác nhận' }}
          </button>
        </div>
      </fieldset>
    </form>

    <div v-else-if="step === 'confirm'">
      <dl class="confirm-box">
        <div class="confirm-row"><dt>Bạn đọc</dt><dd>{{ readerLabel(preview.reader) }}</dd></div>
        <div class="confirm-row"><dt>Tình trạng mượn</dt><dd>{{ readerSummary(preview.reader) }}</dd></div>
        <div class="confirm-row"><dt>Sách</dt><dd>{{ bookLabel(preview.book) }}</dd></div>
        <div v-if="preview.book.isbn" class="confirm-row"><dt>ISBN</dt><dd>{{ preview.book.isbn }}</dd></div>
        <div class="confirm-row"><dt>Vị trí kệ</dt><dd>{{ preview.book.shelf || 'Chưa ghi' }}</dd></div>
        <div class="confirm-row"><dt>Số sách còn lại</dt><dd>{{ preview.book.available }} / {{ preview.book.quantity }} cuốn</dd></div>
        <div class="confirm-row"><dt>Ngày mượn</dt><dd>{{ preview.borrowed_date }}</dd></div>
        <div class="confirm-row"><dt>Hạn trả</dt><dd>{{ preview.return_plan_date }}</dd></div>
        <div class="confirm-row"><dt>Ghi chú</dt><dd class="note">{{ preview.description || '—' }}</dd></div>
      </dl>
      <div class="actions">
        <button type="button" class="btn btn-secondary" :disabled="busy !== ''" @click="edit">Sửa lại</button>
        <button type="button" class="btn btn-primary" :disabled="busy !== ''" @click="save">
          {{ busy === 'save' ? 'Đang lưu…' : 'Lưu phiếu mượn' }}
        </button>
      </div>
    </div>

    <div v-else>
      <p class="alert alert-success" role="status">
        Đã lập phiếu mượn: <strong>{{ result.book.name }}</strong> cho
        <strong>{{ result.reader.user_code || 'Chưa cấp mã' }} – {{ result.reader.name }}</strong>,
        hạn trả <span class="nowrap">{{ result.return_plan_date }}</span>.
      </p>
      <div class="actions">
        <button type="button" class="btn btn-primary" @click="lendAgain">Mượn tiếp cho bạn đọc này</button>
        <button type="button" class="btn" disabled aria-describedby="ledger-note">Về Sổ cái</button>
      </div>
      <p id="ledger-note" class="field-hint ledger-note">Sổ cái (No12) chưa được triển khai nên nút này tạm khóa.</p>
    </div>
  </section>
</template>

<style scoped>
.loan-create {
  max-width: 720px;
  margin: 0 auto;
}

h2 {
  margin: 0 0 16px;
  font-size: 1.15rem;
}

fieldset {
  border: 0;
  margin: 0;
  padding: 0;
  min-width: 0;
}

.lookup {
  margin-bottom: 6px;
}

.date {
  max-width: 220px;
}

textarea {
  resize: vertical;
  font-family: inherit;
}

.label {
  display: block;
  font-weight: 600;
  font-size: 0.92rem;
}

.value {
  margin: 4px 0 0;
}

.info {
  margin: 6px 0 0;
  font-size: 0.9rem;
  color: #0369a1;
}

.warning {
  margin: 4px 0 0;
  font-size: 0.88rem;
  color: #92400e;
}

dl {
  margin-top: 0;
}

.confirm-row {
  gap: 16px;
}

dt {
  color: #475569;
  white-space: nowrap;
}

dd {
  margin: 0;
  font-weight: 600;
  text-align: right;
  overflow-wrap: anywhere;
}

.note {
  white-space: pre-wrap;
}

.nowrap {
  white-space: nowrap;
}

.ledger-note {
  text-align: right;
}
</style>
