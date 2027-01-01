<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  fetchCategoryById,
  updateCategory,
  validateCategoryUpdate,
} from '../api/categories'

const emit = defineEmits(['updated', 'back-to-list'])
const route = useRoute()
const router = useRouter()

const categoryId = computed(() => String(route.params.id ?? '').trim())

const step = ref('input') // 'input' | 'confirm' | 'done'
const loading = ref(true)
const loadFailed = ref(false)
const submitting = ref(false)
const generalError = ref('')
const updatedItem = ref(null)

const form = reactive({
  code: '',
  name: '',
  sort_order: '',
})

const fieldErrors = reactive({
  code: '',
  name: '',
  sort_order: '',
})

let loadSeq = 0
let activeController = null

function clearErrors() {
  generalError.value = ''
  fieldErrors.code = ''
  fieldErrors.name = ''
  fieldErrors.sort_order = ''
}

function applyApiErrors(err) {
  const errors = err?.errors || {}
  fieldErrors.code = errors.code || ''
  fieldErrors.name = errors.name || ''
  fieldErrors.sort_order = errors.sort_order || ''

  if (!fieldErrors.code && !fieldErrors.name && !fieldErrors.sort_order) {
    generalError.value = err.message || 'Không thể xử lý yêu cầu.'
  } else {
    generalError.value = err.message || 'Vui lòng kiểm tra lại thông tin đã nhập.'
  }
}

function buildPayload() {
  return {
    code: form.code.trim(),
    name: form.name.trim(),
    sort_order: String(form.sort_order).trim(),
  }
}

async function loadCategory() {
  const id = categoryId.value
  const seq = ++loadSeq
  if (activeController) {
    activeController.abort()
  }

  clearErrors()
  loadFailed.value = false
  step.value = 'input'
  updatedItem.value = null

  if (!/^\d+$/.test(id) || Number(id) < 1) {
    router.replace({
      name: 'categories',
      query: { notice: 'Không tìm thấy thể loại cần sửa.' },
    })
    return
  }

  const controller = new AbortController()
  activeController = controller
  loading.value = true
  try {
    const data = await fetchCategoryById(id, { signal: controller.signal })
    if (seq !== loadSeq) {
      return
    }
    form.code = data.code ?? ''
    form.name = data.name ?? ''
    form.sort_order = String(data.sort_order ?? '')
  } catch (err) {
    if (err?.name === 'AbortError' || seq !== loadSeq) {
      return
    }
    if (err?.status === 404 || err?.status === 422) {
      router.replace({
        name: 'categories',
        query: { notice: err.message || 'Không tìm thấy thể loại cần sửa.' },
      })
      return
    }
    loadFailed.value = true
    generalError.value = err.message || 'Không thể tải thông tin thể loại.'
  } finally {
    if (seq === loadSeq) {
      loading.value = false
      activeController = null
    }
  }
}

async function goToConfirm() {
  if (submitting.value || loadFailed.value) {
    return
  }
  clearErrors()
  submitting.value = true
  try {
    const validated = await validateCategoryUpdate(categoryId.value, buildPayload())
    form.code = validated.code
    form.name = validated.name
    form.sort_order = String(validated.sort_order)
    step.value = 'confirm'
  } catch (err) {
    if (err?.status === 404) {
      router.replace({
        name: 'categories',
        query: { notice: err.message || 'Không tìm thấy thể loại cần sửa.' },
      })
      return
    }
    applyApiErrors(err)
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
  try {
    const saved = await updateCategory(categoryId.value, buildPayload())
    updatedItem.value = saved
    step.value = 'done'
    emit('updated', saved)
  } catch (err) {
    if (err?.status === 404) {
      router.replace({
        name: 'categories',
        query: { notice: err.message || 'Không tìm thấy thể loại cần sửa.' },
      })
      return
    }
    applyApiErrors(err)
    if (err?.status === 422) {
      step.value = 'input'
    }
  } finally {
    submitting.value = false
  }
}

function goList() {
  emit('back-to-list')
  router.push({ name: 'categories' })
}

function goHome() {
  router.push({ name: 'home' })
}

watch(categoryId, () => {
  loadCategory()
})

onMounted(() => {
  loadCategory()
})

onBeforeUnmount(() => {
  loadSeq++
  if (activeController) {
    activeController.abort()
    activeController = null
  }
})
</script>

<template>
  <section class="blk">
    <div class="blk-header">
      <h2 class="blk-title">
        THỂ LOẠI › SỬA —
        <template v-if="step === 'input'">1) NHẬP THÔNG TIN</template>
        <template v-else-if="step === 'confirm'">2) XÁC NHẬN THÔNG TIN</template>
        <template v-else>3) HOÀN TẤT</template>
      </h2>
    </div>

    <div class="stepper" aria-label="Các bước sửa thể loại">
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

    <p v-if="loading" role="status" class="empty-state">Đang tải thông tin thể loại...</p>

    <template v-else>
      <div v-if="generalError" class="alert alert-error" role="alert">
        {{ generalError }}
      </div>

      <div v-if="loadFailed" class="btns">
        <button type="button" class="btn btn-secondary" @click="goList">Về danh sách</button>
        <button type="button" class="btn btn-primary" @click="loadCategory">Thử lại</button>
      </div>

      <!-- Bước 1: Nhập thông tin -->
      <form v-else-if="step === 'input'" class="form-stack" @submit.prevent="goToConfirm" novalidate>
        <div class="fr">
          <label for="edit-cat-code">
            Mã thể loại <span class="required">*</span>
          </label>
          <div class="ctl">
            <input
              id="edit-cat-code"
              v-model="form.code"
              type="text"
              class="input input-short"
              :class="{ 'has-error': Boolean(fieldErrors.code) }"
              placeholder="Ví dụ: IT01"
            />
            <p v-if="fieldErrors.code" class="field-error">{{ fieldErrors.code }}</p>
            <p v-else class="field-hint">Bắt buộc, tối đa 10 ký tự, chỉ gồm chữ in hoa và số.</p>
          </div>
        </div>

        <div class="fr">
          <label for="edit-cat-name">
            Tên thể loại <span class="required">*</span>
          </label>
          <div class="ctl">
            <input
              id="edit-cat-name"
              v-model="form.name"
              type="text"
              class="input"
              :class="{ 'has-error': Boolean(fieldErrors.name) }"
              placeholder="Ví dụ: Công nghệ thông tin"
            />
            <p v-if="fieldErrors.name" class="field-error">{{ fieldErrors.name }}</p>
            <p v-else class="field-hint">Bắt buộc, tối đa 50 ký tự, không trùng với thể loại khác.</p>
          </div>
        </div>

        <div class="fr">
          <label for="edit-cat-order">
            Thứ tự hiển thị <span class="required">*</span>
          </label>
          <div class="ctl">
            <input
              id="edit-cat-order"
              v-model="form.sort_order"
              type="text"
              inputmode="numeric"
              class="input input-short"
              :class="{ 'has-error': Boolean(fieldErrors.sort_order) }"
              placeholder="Ví dụ: 10"
            />
            <p v-if="fieldErrors.sort_order" class="field-error">{{ fieldErrors.sort_order }}</p>
            <p v-else class="field-hint">Số nguyên từ 0 đến 999. Số nhỏ hiển thị trước trong danh sách chọn.</p>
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
          Vui lòng kiểm tra lại thông tin thể loại trước khi cập nhật:
        </p>

        <div class="fr">
          <span class="fr-label">Mã thể loại</span>
          <div class="ctl">
            <input type="text" class="input input-short" :value="form.code" readonly />
          </div>
        </div>

        <div class="fr">
          <span class="fr-label">Tên thể loại</span>
          <div class="ctl">
            <input type="text" class="input" :value="form.name" readonly />
          </div>
        </div>

        <div class="fr">
          <span class="fr-label">Thứ tự hiển thị</span>
          <div class="ctl">
            <input type="text" class="input input-short" :value="form.sort_order" readonly />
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
            {{ submitting ? 'Đang cập nhật...' : 'Cập nhật' }}
          </button>
        </div>
      </div>

      <!-- Bước 3: Hoàn tất -->
      <div v-else>
        <div class="alert alert-success">
          Bạn đã cập nhật thành công thể loại.
        </div>

        <div v-if="updatedItem" class="confirm-box">
          <div class="confirm-row">
            <span>ID</span>
            <strong>#{{ updatedItem.id }}</strong>
          </div>
          <div class="confirm-row">
            <span>Mã thể loại</span>
            <span><strong class="code-pill">{{ updatedItem.code }}</strong></span>
          </div>
          <div class="confirm-row">
            <span>Tên thể loại</span>
            <strong>{{ updatedItem.name }}</strong>
          </div>
          <div class="confirm-row">
            <span>Thứ tự hiển thị</span>
            <strong>{{ updatedItem.sort_order }}</strong>
          </div>
        </div>

        <div class="btns">
          <button type="button" class="btn btn-secondary" @click="goHome">
            Trở về trang chủ
          </button>
          <button type="button" class="btn btn-primary" @click="goList">
            Trở về danh sách
          </button>
        </div>
      </div>
    </template>
  </section>
</template>
