<script setup>
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { createCategory, validateCategory } from '../api/categories'

const emit = defineEmits(['created', 'back-to-list'])
const router = useRouter()

const step = ref('input') // 'input' | 'confirm' | 'done'
const submitting = ref(false)
const generalError = ref('')
const createdItem = ref(null)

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

async function goToConfirm() {
  if (submitting.value) {
    return
  }
  clearErrors()
  submitting.value = true
  try {
    const validated = await validateCategory(buildPayload())
    form.code = validated.code
    form.name = validated.name
    form.sort_order = String(validated.sort_order)
    step.value = 'confirm'
  } catch (err) {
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
    const saved = await createCategory(buildPayload())
    createdItem.value = saved
    step.value = 'done'
    emit('created', saved)
  } catch (err) {
    applyApiErrors(err)
    if (err.status === 422) {
      step.value = 'input'
    }
  } finally {
    submitting.value = false
  }
}

function startAnother() {
  clearErrors()
  form.code = ''
  form.name = ''
  form.sort_order = ''
  createdItem.value = null
  step.value = 'input'
}

function goList() {
  emit('back-to-list')
  router.push({ name: 'categories' })
}

function goHome() {
  router.push({ name: 'home' })
}
</script>

<template>
  <section class="blk">
    <div class="blk-header">
      <h2 class="blk-title">
        THỂ LOẠI › ĐĂNG KÝ —
        <template v-if="step === 'input'">1) NHẬP THÔNG TIN</template>
        <template v-else-if="step === 'confirm'">2) XÁC NHẬN THÔNG TIN</template>
        <template v-else>3) HOÀN TẤT</template>
      </h2>
    </div>

    <div class="stepper" aria-label="Các bước đăng ký thể loại">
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

    <!-- Bước 1: Nhập thông tin -->
    <form v-if="step === 'input'" class="form-stack" @submit.prevent="goToConfirm" novalidate>
      <div class="fr">
        <label for="cat-code">
          Mã thể loại <span class="required">*</span>
        </label>
        <div class="ctl">
          <input
            id="cat-code"
            v-model="form.code"
            type="text"
            class="input input-short"
            :class="{ 'has-error': Boolean(fieldErrors.code) }"
            placeholder="Ví dụ: AI01"
          />
          <p v-if="fieldErrors.code" class="field-error">{{ fieldErrors.code }}</p>
          <p v-else class="field-hint">Bắt buộc, tối đa 10 ký tự, chỉ gồm chữ in hoa và số.</p>
        </div>
      </div>

      <div class="fr">
        <label for="cat-name">
          Tên thể loại <span class="required">*</span>
        </label>
        <div class="ctl">
          <input
            id="cat-name"
            v-model="form.name"
            type="text"
            class="input"
            :class="{ 'has-error': Boolean(fieldErrors.name) }"
            placeholder="Ví dụ: Trí tuệ nhân tạo"
          />
          <p v-if="fieldErrors.name" class="field-error">{{ fieldErrors.name }}</p>
          <p v-else class="field-hint">Bắt buộc, tối đa 50 ký tự, không trùng với thể loại đã có.</p>
        </div>
      </div>

      <div class="fr">
        <label for="cat-order">
          Thứ tự hiển thị <span class="required">*</span>
        </label>
        <div class="ctl">
          <input
            id="cat-order"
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
        Vui lòng kiểm tra lại thông tin thể loại trước khi đăng ký:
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
          {{ submitting ? 'Đang đăng ký...' : 'Đăng ký' }}
        </button>
      </div>
    </div>

    <!-- Bước 3: Hoàn tất -->
    <div v-else>
      <div class="alert alert-success">
        Bạn đã đăng ký thành công thể loại.
      </div>

      <div v-if="createdItem" class="confirm-box">
        <div class="confirm-row">
          <span>ID</span>
          <strong>#{{ createdItem.id }}</strong>
        </div>
        <div class="confirm-row">
          <span>Mã thể loại</span>
          <span><strong class="code-pill">{{ createdItem.code }}</strong></span>
        </div>
        <div class="confirm-row">
          <span>Tên thể loại</span>
          <strong>{{ createdItem.name }}</strong>
        </div>
        <div class="confirm-row">
          <span>Thứ tự hiển thị</span>
          <strong>{{ createdItem.sort_order }}</strong>
        </div>
      </div>

      <div class="btns">
        <button type="button" class="btn btn-secondary" @click="goHome">
          Trở về trang chủ
        </button>
        <button type="button" class="btn btn-secondary" @click="startAnother">
          Đăng ký thể loại khác
        </button>
        <button type="button" class="btn btn-primary" @click="goList">
          Trở về danh sách
        </button>
      </div>
    </div>
  </section>
</template>
