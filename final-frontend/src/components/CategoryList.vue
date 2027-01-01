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
  <section class="blk">
    <div class="blk-header">
      <div>
        <h2 class="blk-title">THỂ LOẠI › TÌM KIẾM</h2>
        <p class="blk-subtitle">Quản lý danh mục thể loại sách, thứ tự hiển thị và số đầu sách liên kết.</p>
      </div>
      <button type="button" class="btn btn-primary" @click="goCreate">
        + Thêm thể loại
      </button>
    </div>

    <form class="form-stack" @submit.prevent="submitSearch">
      <div class="fr">
        <label for="cat-search-keyword">Từ khóa</label>
        <div class="ctl">
          <input
            id="cat-search-keyword"
            v-model="searchInput"
            type="text"
            class="input input-wide"
            placeholder="Tìm theo mã hoặc tên thể loại..."
            aria-label="Từ khóa"
          />
        </div>
      </div>

      <div class="btns">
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
      </div>
    </form>

    <div v-if="actionSuccess" class="alert alert-success" role="status" style="margin-top: 14px">
      {{ actionSuccess }}
    </div>

    <div v-if="actionError" class="alert alert-error" role="alert" style="margin-top: 14px">
      {{ actionError }}
    </div>

    <div v-if="errorMessage" class="alert alert-error" role="alert" style="margin-top: 14px">
      {{ errorMessage }}
    </div>

    <template v-else>
      <div class="cnt-row">
        <p class="count-text">
          <span v-if="loading">Đang tải dữ liệu...</span>
          <span v-else>
            Số thể loại tìm thấy: <strong>{{ total }}</strong>
            <template v-if="activeQuery">
              (từ khóa "<strong>{{ activeQuery }}</strong>")
            </template>
          </span>
        </p>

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
        <p style="margin: 0 0 6px; font-weight: 600">Không tìm thấy thể loại nào phù hợp.</p>
        <p style="margin: 0; font-size: 13px">
          Hãy thử từ khóa khác hoặc xóa bộ lọc để xem toàn bộ danh sách.
        </p>
      </div>

      <div v-else class="table-wrap">
        <table class="lst">
          <thead>
            <tr>
              <th style="width: 60px">STT</th>
              <th style="width: 130px">Mã</th>
              <th>Tên thể loại</th>
              <th class="num" style="width: 100px">Thứ tự</th>
              <th class="num" style="width: 120px">Số đầu sách</th>
              <th style="width: 140px">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(item, idx) in items" :key="item.id">
              <td>{{ (page - 1) * limit + idx + 1 }}</td>
              <td>
                <span class="code-pill">{{ item.code }}</span>
              </td>
              <td>{{ item.name }}</td>
              <td class="num">{{ item.sort_order }}</td>
              <td class="num">{{ item.book_count ?? 0 }}</td>
              <td class="act">
                <div class="row-actions">
                  <button
                    type="button"
                    class="btn btn-sm"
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

      <div v-if="total > 0" class="pg">
        <span>Trang <strong>{{ page }}</strong> / {{ totalPages }}</span>
        <div class="pn">
          <button
            type="button"
            :disabled="loading || page <= 1"
            @click="goToPage(page - 1)"
          >
            Trước
          </button>
          <button
            v-for="p in totalPages"
            :key="p"
            type="button"
            :class="{ on: p === page }"
            :disabled="loading"
            @click="goToPage(p)"
          >
            {{ p }}
          </button>
          <button
            type="button"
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
      <div class="dlg">
        <div class="dlg-h">
          <span id="delete-category-title">Xác nhận xóa thể loại</span>
          <button type="button" class="x" aria-label="Đóng" :disabled="deleting" @click="cancelDelete">
            ×
          </button>
        </div>
        <p style="margin: 0 0 12px">
          Bạn có chắc chắn muốn xóa thể loại
          <strong>{{ deleteTarget.name }}</strong>
          (<span class="code-pill">{{ deleteTarget.code }}</span>)?
        </p>
        <p v-if="(deleteTarget.book_count ?? 0) > 0" class="alert alert-error" style="margin-bottom: 12px">
          Thể loại đang có sách, không thể xóa.
        </p>
        <div class="btns actions-end">
          <button type="button" class="btn btn-secondary" :disabled="deleting" @click="cancelDelete">
            Hủy
          </button>
          <button
            type="button"
            class="btn btn-danger btn-solid"
            :disabled="deleting"
            @click="confirmDelete"
          >
            {{ deleting ? 'Đang xóa...' : 'Xác nhận xóa' }}
          </button>
        </div>
      </div>
    </div>
  </section>
</template>
