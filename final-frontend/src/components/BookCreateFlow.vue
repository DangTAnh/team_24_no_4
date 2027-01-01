<script setup>
import { onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { fetchAllCategories } from '../api/categories'
import {
  createBook,
  deleteUnusedBookCover,
  uploadBookCover,
  validateBook,
} from '../api/books'

const COVER_MAX_BYTES = 2 * 1024 * 1024
const COVER_ERROR_MSG = 'Ảnh bìa phải là jpg, jpeg, png và không quá 2MB.'
const ALLOWED_COVER_EXT = ['jpg', 'jpeg', 'png']

const router = useRouter()

const step = ref('input') // 'input' | 'confirm' | 'done'
const categories = ref([])
const loadingCategories = ref(true)
const submitting = ref(false)
const generalError = ref('')

const confirmedData = ref(null)
const createdBook = ref(null)

const coverInputRef = ref(null)
const coverFile = ref(null)
const coverPreviewUrl = ref('')
const uploadedCoverFilename = ref('')

const form = reactive({
  category_id: '',
  isbn: '',
  name: '',
  author: '',
  publisher: '',
  publish_year: '',
  shelf: '',
  quantity: '1',
  description: '',
})

const fieldErrors = reactive({
  category_id: '',
  isbn: '',
  name: '',
  author: '',
  publisher: '',
  publish_year: '',
  shelf: '',
  quantity: '',
  cover: '',
  description: '',
})

function clearErrors() {
  generalError.value = ''
  for (const key of Object.keys(fieldErrors)) {
    fieldErrors[key] = ''
  }
}

function applyApiErrors(err) {
  const errors = err?.errors || {}
  let hasFieldError = false
  for (const key of Object.keys(fieldErrors)) {
    fieldErrors[key] = errors[key] || ''
    if (fieldErrors[key]) {
      hasFieldError = true
    }
  }
  generalError.value =
    err.message ||
    (hasFieldError ? 'Vui lòng kiểm tra lại thông tin đã nhập.' : 'Không thể xử lý yêu cầu.')
}

function revokePreviewUrl() {
  if (coverPreviewUrl.value) {
    URL.revokeObjectURL(coverPreviewUrl.value)
    coverPreviewUrl.value = ''
  }
}

function clearCoverSelection() {
  revokePreviewUrl()
  coverFile.value = null
  uploadedCoverFilename.value = ''
  fieldErrors.cover = ''
  if (coverInputRef.value) {
    coverInputRef.value.value = ''
  }
}

function handleCoverChange(event) {
  fieldErrors.cover = ''
  uploadedCoverFilename.value = ''
  const file = event.target.files?.[0] || null
  if (!file) {
    revokePreviewUrl()
    coverFile.value = null
    return
  }

  const ext = file.name.includes('.') ? file.name.split('.').pop().toLowerCase() : ''
  if (!ALLOWED_COVER_EXT.includes(ext) || file.size <= 0 || file.size > COVER_MAX_BYTES) {
    revokePreviewUrl()
    coverFile.value = null
    fieldErrors.cover = COVER_ERROR_MSG
    return
  }

  revokePreviewUrl()
  coverFile.value = file
  coverPreviewUrl.value = URL.createObjectURL(file)
}

function buildPayload(coverFilename = null) {
  return {
    category_id: form.category_id === '' ? '' : String(form.category_id).trim(),
    isbn: form.isbn.trim(),
    name: form.name.trim(),
    author: form.author.trim(),
    publisher: form.publisher.trim(),
    publish_year: String(form.publish_year).trim(),
    shelf: form.shelf.trim(),
    quantity: String(form.quantity).trim(),
    cover: coverFilename,
    description: form.description.trim(),
  }
}

async function loadCategories() {
  loadingCategories.value = true
  try {
    const data = await fetchAllCategories()
    categories.value = data.items || []
  } catch (err) {
    generalError.value = err.message || 'Không thể tải danh sách thể loại.'
  } finally {
    loadingCategories.value = false
  }
}

async function goToConfirm() {
  if (submitting.value) {
    return
  }
  const existingCoverErr = fieldErrors.cover
  clearErrors()
  submitting.value = true
  try {
    let coverErr = existingCoverErr
    if (coverFile.value && !coverErr) {
      try {
        await uploadBookCover(coverFile.value, { validateOnly: true })
      } catch (err) {
        coverErr = err?.errors?.cover || err.message || COVER_ERROR_MSG
      }
    }

    let validated = null
    try {
      validated = await validateBook(buildPayload(null))
    } catch (err) {
      applyApiErrors(err)
    }

    if (coverErr) {
      fieldErrors.cover = coverErr
      generalError.value = generalError.value || 'Vui lòng kiểm tra lại thông tin đã nhập.'
    }

    if (validated && !coverErr) {
      confirmedData.value = validated
      form.category_id = String(validated.category_id)
      form.isbn = validated.isbn ?? ''
      form.name = validated.name
      form.author = validated.author
      form.publisher = validated.publisher ?? ''
      form.publish_year = validated.publish_year != null ? String(validated.publish_year) : ''
      form.shelf = validated.shelf ?? ''
      form.quantity = String(validated.quantity)
      form.description = validated.description ?? ''
      step.value = 'confirm'
    }
  } finally {
    submitting.value = false
  }
}

function backToEdit() {
  clearErrors()
  step.value = 'input'
}

async function confirmAndSave() {
  if (submitting.value) {
    return
  }
  clearErrors()
  submitting.value = true
  let uploadedInThisAttempt = ''
  try {
    let coverFilename = uploadedCoverFilename.value || null
    if (coverFile.value && !coverFilename) {
      const uploaded = await uploadBookCover(coverFile.value)
      coverFilename = uploaded.filename
      uploadedInThisAttempt = coverFilename
    }

    const saved = await createBook(buildPayload(coverFilename))
    uploadedCoverFilename.value = coverFilename || ''
    createdBook.value = saved
    step.value = 'done'
  } catch (err) {
    if (uploadedInThisAttempt) {
      deleteUnusedBookCover(uploadedInThisAttempt).catch(() => {})
      uploadedCoverFilename.value = ''
    }
    applyApiErrors(err)
    if (err?.status === 422) {
      step.value = 'input'
    }
  } finally {
    submitting.value = false
  }
}

function startAnother() {
  clearErrors()
  clearCoverSelection()
  form.category_id = ''
  form.isbn = ''
  form.name = ''
  form.author = ''
  form.publisher = ''
  form.publish_year = ''
  form.shelf = ''
  form.quantity = '1'
  form.description = ''
  confirmedData.value = null
  createdBook.value = null
  step.value = 'input'
}

function goList() {
  router.push({ name: 'books' })
}

function goHome() {
  router.push({ name: 'home' })
}

onMounted(() => {
  loadCategories()
})

onBeforeUnmount(() => {
  revokePreviewUrl()
})
</script>

<template>
  <section class="blk">
    <div class="blk-header">
      <h2 class="blk-title">
        SÁCH › ĐĂNG KÝ —
        <template v-if="step === 'input'">1) NHẬP THÔNG TIN</template>
        <template v-else-if="step === 'confirm'">2) XÁC NHẬN THÔNG TIN</template>
        <template v-else>3) HOÀN TẤT</template>
      </h2>
    </div>

    <div class="stepper" aria-label="Các bước đăng ký sách">
      <div
        class="step-item"
        :class="{ active: step === 'input', done: step === 'confirm' || step === 'done' }"
      >
        1. Nhập thông tin
      </div>
      <div
        class="step-item"
        :class="{ active: step === 'confirm', done: step === 'done' }"
      >
        2. Xác nhận thông tin
      </div>
      <div class="step-item" :class="{ active: step === 'done', done: step === 'done' }">
        3. Hoàn tất
      </div>
    </div>

    <div v-if="generalError" class="alert alert-error" role="alert">
      {{ generalError }}
    </div>

    <!-- Bước 1: Nhập thông tin (10 trường theo đúng thứ tự đặc tả) -->
    <form v-if="step === 'input'" class="form-stack" @submit.prevent="goToConfirm" novalidate>
      <div class="fr">
        <label for="book-category">
          Thể loại <span class="required">*</span>
        </label>
        <div class="ctl">
          <select
            id="book-category"
            v-model="form.category_id"
            class="input"
            :class="{ 'has-error': Boolean(fieldErrors.category_id) }"
            :disabled="loadingCategories"
          >
            <option value="">-- Chọn thể loại --</option>
            <option v-for="cat in categories" :key="cat.id" :value="String(cat.id)">
              {{ cat.name }} ({{ cat.code }})
            </option>
          </select>
          <p v-if="fieldErrors.category_id" class="field-error">{{ fieldErrors.category_id }}</p>
        </div>
      </div>

      <div class="fr">
        <label for="book-isbn">ISBN</label>
        <div class="ctl">
          <input
            id="book-isbn"
            v-model="form.isbn"
            type="text"
            class="input"
            :class="{ 'has-error': Boolean(fieldErrors.isbn) }"
            placeholder="Ví dụ: 978-604-323-6501"
          />
          <p v-if="fieldErrors.isbn" class="field-error">{{ fieldErrors.isbn }}</p>
          <p v-else class="field-hint">
            Không bắt buộc. 10 hoặc 13 chữ số; hệ thống bỏ dấu gạch ngang trước khi kiểm tra và lưu.
          </p>
        </div>
      </div>

      <div class="fr">
        <label for="book-name">
          Tên sách <span class="required">*</span>
        </label>
        <div class="ctl">
          <input
            id="book-name"
            v-model="form.name"
            type="text"
            class="input input-wide"
            :class="{ 'has-error': Boolean(fieldErrors.name) }"
            placeholder="Nhập tên sách..."
          />
          <p v-if="fieldErrors.name" class="field-error">{{ fieldErrors.name }}</p>
          <p v-else class="field-hint">Bắt buộc, tối đa 250 ký tự.</p>
        </div>
      </div>

      <div class="fr">
        <label for="book-author">
          Tác giả <span class="required">*</span>
        </label>
        <div class="ctl">
          <input
            id="book-author"
            v-model="form.author"
            type="text"
            class="input input-wide"
            :class="{ 'has-error': Boolean(fieldErrors.author) }"
            placeholder="Nhiều tác giả ngăn cách bằng dấu phẩy..."
          />
          <p v-if="fieldErrors.author" class="field-error">{{ fieldErrors.author }}</p>
          <p v-else class="field-hint">Bắt buộc, tối đa 250 ký tự.</p>
        </div>
      </div>

      <div class="fr">
        <label for="book-publisher">Nhà xuất bản</label>
        <div class="ctl">
          <input
            id="book-publisher"
            v-model="form.publisher"
            type="text"
            class="input"
            :class="{ 'has-error': Boolean(fieldErrors.publisher) }"
            placeholder="Ví dụ: NXB Khoa học và Kỹ thuật"
          />
          <p v-if="fieldErrors.publisher" class="field-error">{{ fieldErrors.publisher }}</p>
          <p v-else class="field-hint">Không bắt buộc, tối đa 100 ký tự.</p>
        </div>
      </div>

      <div class="fr">
        <label for="book-year">Năm xuất bản</label>
        <div class="ctl">
          <input
            id="book-year"
            v-model="form.publish_year"
            type="text"
            inputmode="numeric"
            class="input input-short"
            :class="{ 'has-error': Boolean(fieldErrors.publish_year) }"
            placeholder="Ví dụ: 2025"
          />
          <p v-if="fieldErrors.publish_year" class="field-error">{{ fieldErrors.publish_year }}</p>
          <p v-else class="field-hint">Không bắt buộc, số nguyên từ 1900 đến năm hiện tại.</p>
        </div>
      </div>

      <div class="fr">
        <label for="book-shelf">Vị trí kệ</label>
        <div class="ctl">
          <input
            id="book-shelf"
            v-model="form.shelf"
            type="text"
            class="input input-short"
            :class="{ 'has-error': Boolean(fieldErrors.shelf) }"
            placeholder="Ví dụ: A2-05"
          />
          <p v-if="fieldErrors.shelf" class="field-error">{{ fieldErrors.shelf }}</p>
          <p v-else class="field-hint">Không bắt buộc, tối đa 20 ký tự.</p>
        </div>
      </div>

      <div class="fr">
        <label for="book-quantity">
          Số lượng <span class="required">*</span>
        </label>
        <div class="ctl">
          <input
            id="book-quantity"
            v-model="form.quantity"
            type="text"
            inputmode="numeric"
            class="input input-short"
            :class="{ 'has-error': Boolean(fieldErrors.quantity) }"
          />
          <p v-if="fieldErrors.quantity" class="field-error">{{ fieldErrors.quantity }}</p>
          <p v-else class="field-hint">Bắt buộc, số nguyên từ 1 đến 999.</p>
        </div>
      </div>

      <div class="fr">
        <label for="book-cover">Ảnh bìa</label>
        <div class="ctl">
          <input
            id="book-cover"
            ref="coverInputRef"
            type="file"
            accept=".jpg,.jpeg,.png,image/jpeg,image/png"
            class="input"
            :class="{ 'has-error': Boolean(fieldErrors.cover) }"
            @change="handleCoverChange"
          />
          <p v-if="fieldErrors.cover" class="field-error">{{ fieldErrors.cover }}</p>
          <p v-else class="field-hint">Không bắt buộc. Chỉ chấp nhận jpg, jpeg, png; tối đa 2MB.</p>

          <div v-if="coverPreviewUrl" class="cover-preview-box">
            <img :src="coverPreviewUrl" alt="Xem trước ảnh bìa" class="cover-preview-img" />
            <div>
              <div style="font-size: 13px; font-weight: 600">{{ coverFile?.name }}</div>
              <button
                type="button"
                class="btn btn-sm btn-secondary"
                style="margin-top: 8px"
                @click="clearCoverSelection"
              >
                Bỏ chọn ảnh
              </button>
            </div>
          </div>
        </div>
      </div>

      <div class="fr">
        <label for="book-description">Mô tả</label>
        <div class="ctl">
          <textarea
            id="book-description"
            v-model="form.description"
            rows="4"
            class="input"
            :class="{ 'has-error': Boolean(fieldErrors.description) }"
            placeholder="Nhập mô tả tóm tắt nội dung sách..."
          ></textarea>
          <p v-if="fieldErrors.description" class="field-error">{{ fieldErrors.description }}</p>
          <p v-else class="field-hint">Không bắt buộc, tối đa 2000 ký tự.</p>
        </div>
      </div>

      <div class="btns">
        <button type="button" class="btn btn-secondary" @click="goList">
          Về danh sách
        </button>
        <button type="submit" class="btn btn-primary" :disabled="submitting">
          {{ submitting ? 'Đang kiểm tra...' : 'Xác nhận' }}
        </button>
      </div>
    </form>

    <!-- Bước 2: Xác nhận thông tin (chỉ đọc theo mẫu) -->
    <div v-else-if="step === 'confirm'" class="form-stack">
      <p style="margin: 0 0 14px; color: var(--ink-muted)">
        Vui lòng kiểm tra lại thông tin sách trước khi đăng ký:
      </p>

      <div class="fr">
        <span class="fr-label">Thể loại</span>
        <div class="ctl">
          <div class="readonly-box">
            {{ confirmedData?.category_name }} ({{ confirmedData?.category_code }})
          </div>
        </div>
      </div>

      <div class="fr">
        <span class="fr-label">ISBN</span>
        <div class="ctl">
          <div class="readonly-box">{{ confirmedData?.isbn || '—' }}</div>
        </div>
      </div>

      <div class="fr">
        <span class="fr-label">Tên sách</span>
        <div class="ctl">
          <div class="readonly-box input-wide">{{ confirmedData?.name }}</div>
        </div>
      </div>

      <div class="fr">
        <span class="fr-label">Tác giả</span>
        <div class="ctl">
          <div class="readonly-box input-wide">{{ confirmedData?.author }}</div>
        </div>
      </div>

      <div class="fr">
        <span class="fr-label">Nhà xuất bản</span>
        <div class="ctl">
          <div class="readonly-box">{{ confirmedData?.publisher || '—' }}</div>
        </div>
      </div>

      <div class="fr">
        <span class="fr-label">Năm xuất bản</span>
        <div class="ctl">
          <div class="readonly-box input-short">{{ confirmedData?.publish_year ?? '—' }}</div>
        </div>
      </div>

      <div class="fr">
        <span class="fr-label">Vị trí kệ</span>
        <div class="ctl">
          <div class="readonly-box input-short">{{ confirmedData?.shelf || '—' }}</div>
        </div>
      </div>

      <div class="fr">
        <span class="fr-label">Số lượng</span>
        <div class="ctl">
          <div class="readonly-box input-short">{{ confirmedData?.quantity }}</div>
        </div>
      </div>

      <div class="fr">
        <span class="fr-label">Ảnh bìa</span>
        <div class="ctl">
          <div v-if="coverPreviewUrl" class="cover-preview-box" style="margin-top: 0">
            <img :src="coverPreviewUrl" alt="Ảnh bìa sẽ lưu" class="cover-preview-img" />
            <div style="font-size: 12.5px; color: var(--ink-muted)">{{ coverFile?.name }}</div>
          </div>
          <div v-else class="readonly-box input-short">—</div>
        </div>
      </div>

      <div class="fr">
        <span class="fr-label">Mô tả</span>
        <div class="ctl">
          <div class="readonly-box input-wide pre">{{ confirmedData?.description || '—' }}</div>
        </div>
      </div>

      <div class="btns">
        <button
          type="button"
          class="btn btn-secondary"
          :disabled="submitting"
          @click="backToEdit"
        >
          Sửa lại
        </button>
        <button
          type="button"
          class="btn btn-primary"
          :disabled="submitting"
          @click="confirmAndSave"
        >
          {{ submitting ? 'Đang đăng ký...' : 'Đăng ký' }}
        </button>
      </div>
    </div>

    <!-- Bước 3: Hoàn tất -->
    <div v-else>
      <div class="alert alert-success">
        Bạn đã đăng ký thành công sách.
      </div>

      <div v-if="createdBook" class="confirm-box">
        <div class="confirm-row">
          <span>ID</span>
          <strong>#{{ createdBook.id }}</strong>
        </div>
        <div class="confirm-row">
          <span>Thể loại</span>
          <strong>{{ createdBook.category_name }} ({{ createdBook.category_code }})</strong>
        </div>
        <div class="confirm-row">
          <span>ISBN</span>
          <strong>{{ createdBook.isbn || '—' }}</strong>
        </div>
        <div class="confirm-row">
          <span>Tên sách</span>
          <strong>{{ createdBook.name }}</strong>
        </div>
        <div class="confirm-row">
          <span>Tác giả</span>
          <strong>{{ createdBook.author }}</strong>
        </div>
        <div class="confirm-row">
          <span>Vị trí kệ</span>
          <strong>{{ createdBook.shelf || '—' }}</strong>
        </div>
        <div class="confirm-row">
          <span>Số lượng</span>
          <strong>{{ createdBook.quantity }}</strong>
        </div>
        <div v-if="createdBook.cover_url" class="confirm-row">
          <span>Ảnh bìa</span>
          <img :src="createdBook.cover_url" :alt="`Ảnh bìa ${createdBook.name}`" class="cover-preview-img" />
        </div>
      </div>

      <div class="btns">
        <button type="button" class="btn btn-secondary" @click="goHome">
          Trở về trang chủ
        </button>
        <button type="button" class="btn btn-secondary" @click="startAnother">
          Đăng ký sách khác
        </button>
        <button type="button" class="btn btn-primary" @click="goList">
          Trở về danh sách
        </button>
      </div>
    </div>
  </section>
</template>
