<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { deleteCategory, fetchCategories } from '../api/categories'

const props = defineProps({
  reloadTrigger: {
    type: Number,
    default: 0,
  },
})

const emit = defineEmits(['go-create', 'go-edit'])

const route = useRoute()
const router = useRouter()

const searchInput = ref('')
const activeQuery = ref('')
const page = ref(1)
const limit = ref(10)

const items = ref([])
const total = ref(0)
const totalPages = ref(1)
const loading = ref(false)
const errorMessage = ref('')

const actionError = ref('')
const actionSuccess = ref('')
const deleteTarget = ref(null)
const deleting = ref(false)

let requestSeq = 0
let activeController = null

async function loadCategories() {
  const seq = ++requestSeq
  if (activeController) {
    activeController.abort()
  }
  const controller = new AbortController()
  activeController = controller

  loading.value = true
  errorMessage.value = ''
  try {
    const data = await fetchCategories(
      {
        q: activeQuery.value,
        page: page.value,
        limit: limit.value,
      },
      { signal: controller.signal },
    )
    if (seq !== requestSeq) {
      return
    }
    items.value = data.items || []
    total.value = data.total ?? 0
    totalPages.value = data.total_pages ?? 1
    page.value = data.page ?? 1
  } catch (err) {
    if (err?.name === 'AbortError' || seq !== requestSeq) {
      return
    }
    items.value = []
    total.value = 0
    totalPages.value = 1
    errorMessage.value = err.message || 'Không thể tải danh sách thể loại.'
  } finally {
    if (seq === requestSeq) {
      loading.value = false
      activeController = null
    }
  }
}

function clearActionMessages() {
  actionError.value = ''
  actionSuccess.value = ''
}

function submitSearch() {
  clearActionMessages()
  activeQuery.value = searchInput.value.trim()
  page.value = 1
  loadCategories()
}

function resetSearch() {
  clearActionMessages()
  searchInput.value = ''
  activeQuery.value = ''
  page.value = 1
  loadCategories()
}

function handleLimitChange() {
  clearActionMessages()
  page.value = 1
  loadCategories()
}

function goToPage(targetPage) {
  if (targetPage < 1 || targetPage > totalPages.value || targetPage === page.value) {
    return
  }
  clearActionMessages()
  page.value = targetPage
  loadCategories()
}

function goCreate() {
  emit('go-create')
  router.push({ name: 'category-create' })
}

function goEdit(item) {
  clearActionMessages()
  emit('go-edit', item.id)
  router.push({ name: 'category-edit', params: { id: String(item.id) } })
}

function openDeleteModal(item) {
  clearActionMessages()
  deleteTarget.value = item
}

function cancelDelete() {
  if (deleting.value) {
    return
  }
  deleteTarget.value = null
}

async function confirmDelete() {
  if (!deleteTarget.value || deleting.value) {
    return
  }
  const target = deleteTarget.value
  deleting.value = true
  clearActionMessages()
  try {
    await deleteCategory(target.id)
    deleteTarget.value = null
    actionSuccess.value = `Đã xóa thể loại "${target.name}" (${target.code}).`
    await loadCategories()
  } catch (err) {
    deleteTarget.value = null
    actionError.value = err.message || 'Không thể xóa thể loại.'
  } finally {
    deleting.value = false
  }
}

watch(
  () => props.reloadTrigger,
  () => {
    loadCategories()
  },
)

onMounted(() => {
  if (typeof route.query.notice === 'string' && route.query.notice.trim() !== '') {
    actionError.value = route.query.notice
    router.replace({ name: 'categories' })
  }
  loadCategories()
})

onBeforeUnmount(() => {
  requestSeq++
  if (activeController) {
    activeController.abort()
    activeController = null
  }
})

defineExpose({ loadCategories })
</script>

<template>
  <section class="card">
    <div class="toolbar">
      <form class="search-form" @submit.prevent="submitSearch">
        <input
          v-model="searchInput"
          type="text"
          class="input"
          placeholder="Tìm theo mã hoặc tên thể loại..."
          aria-label="Từ khóa"
        />
        <button type="submit" class="btn btn-primary" :disabled="loading">Tìm kiếm</button>
        <button
          v-if="activeQuery || searchInput"
          type="button"
          class="btn btn-secondary"
          :disabled="loading"
          @click="resetSearch"
        >
          Xóa lọc
        </button>
      </form>

      <button type="button" class="btn btn-primary" @click="goCreate">
        + Thêm thể loại
      </button>
    </div>

    <div v-if="actionSuccess" class="alert alert-success" role="status">
      {{ actionSuccess }}
    </div>

    <div v-if="actionError" class="alert alert-error" role="alert">
      {{ actionError }}
    </div>

    <div v-if="errorMessage" class="alert alert-error" role="alert">
      {{ errorMessage }}
    </div>

    <template v-else>
      <div class="result-meta result-meta-bar">
        <span v-if="loading">Đang tải dữ liệu...</span>
        <span v-else>
          Số thể loại tìm thấy: <strong>{{ total }}</strong>
          <template v-if="activeQuery">
            (từ khóa "<strong>{{ activeQuery }}</strong>")
          </template>
        </span>

        <label class="limit-picker">
          <span>Hiển thị:</span>
          <select
            v-model.number="limit"
            class="input limit-select"
            @change="handleLimitChange"
          >
            <option :value="10">10 dòng / trang</option>
            <option :value="20">20 dòng / trang</option>
          </select>
        </label>
      </div>

      <div v-if="!loading && items.length === 0" class="empty-state">
        <p style="margin: 0 0 8px; font-weight: 600">Không tìm thấy thể loại nào phù hợp.</p>
        <p style="margin: 0; font-size: 0.9rem">
          Hãy thử từ khóa khác hoặc xóa bộ lọc để xem toàn bộ danh sách.
        </p>
      </div>

      <div v-else class="table-wrap">
        <table>
          <thead>
            <tr>
              <th style="width: 65px">STT</th>
              <th style="width: 130px">Mã</th>
              <th>Tên thể loại</th>
              <th style="width: 110px">Thứ tự</th>
              <th style="width: 120px">Số đầu sách</th>
              <th style="width: 165px">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(item, idx) in items" :key="item.id">
              <td>{{ (page - 1) * limit + idx + 1 }}</td>
              <td>
                <span class="code-pill">{{ item.code }}</span>
              </td>
              <td>{{ item.name }}</td>
              <td>{{ item.sort_order }}</td>
              <td>{{ item.book_count ?? 0 }}</td>
              <td>
                <div class="row-actions">
                  <button
                    type="button"
                    class="btn btn-sm btn-secondary"
                    :disabled="deleting"
                    @click="goEdit(item)"
                  >
                    Sửa
                  </button>
                  <button
                    type="button"
                    class="btn btn-sm btn-danger"
                    :disabled="deleting"
                    @click="openDeleteModal(item)"
                  >
                    Xóa
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-if="total > 0" class="pagination">
        <span class="result-meta" style="margin: 0">
          Trang <strong>{{ page }}</strong> / {{ totalPages }}
        </span>
        <div class="pagination-controls">
          <button
            type="button"
            class="btn btn-sm"
            :disabled="loading || page <= 1"
            @click="goToPage(page - 1)"
          >
            Trước
          </button>
          <button
            type="button"
            class="btn btn-sm"
            :disabled="loading || page >= totalPages"
            @click="goToPage(page + 1)"
          >
            Sau
          </button>
        </div>
      </div>
    </template>

    <div
      v-if="deleteTarget"
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-category-title"
      @click.self="cancelDelete"
    >
      <div class="modal-card">
        <h2 id="delete-category-title" style="margin: 0 0 10px; font-size: 1.08rem">
          Xác nhận xóa thể loại
        </h2>
        <p style="margin: 0 0 12px; color: #334155">
          Bạn có chắc chắn muốn xóa thể loại
          <strong>{{ deleteTarget.name }}</strong>
          (<span class="code-pill">{{ deleteTarget.code }}</span>)?
        </p>
        <p v-if="(deleteTarget.book_count ?? 0) > 0" class="alert alert-error" style="margin-bottom: 12px">
          Thể loại đang có sách, không thể xóa.
        </p>
        <div class="actions">
          <button type="button" class="btn btn-secondary" :disabled="deleting" @click="cancelDelete">
            Hủy
          </button>
          <button type="button" class="btn btn-danger" :disabled="deleting" @click="confirmDelete">
            {{ deleting ? 'Đang xóa...' : 'Xác nhận xóa' }}
          </button>
        </div>
      </div>
    </div>
  </section>
</template>
