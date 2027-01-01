<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { fetchAllCategories } from '../api/categories'
import { fetchBooks } from '../api/books'

const router = useRouter()

const categories = ref([])
const categoryFilter = ref('')
const keywordInput = ref('')
const statusSelection = ref([]) // ['available'] | ['out_of_stock'] | [] | both

const appliedFilters = ref({
  category_id: '',
  q: '',
  statuses: [],
})

const page = ref(1)
const limit = ref(10)
const items = ref([])
const total = ref(0)
const totalPages = ref(1)
const loading = ref(false)
const errorMessage = ref('')

const lightboxBook = ref(null)

let requestSeq = 0
let activeController = null

const hasActiveFilter = computed(() => {
  return (
    categoryFilter.value !== '' ||
    keywordInput.value.trim() !== '' ||
    statusSelection.value.length > 0 ||
    appliedFilters.value.category_id !== '' ||
    appliedFilters.value.q !== '' ||
    appliedFilters.value.statuses.length > 0
  )
})

async function loadCategoryOptions() {
  try {
    const data = await fetchAllCategories()
    categories.value = data.items || []
  } catch {
    categories.value = []
  }
}

async function loadBooks() {
  const seq = ++requestSeq
  if (activeController) {
    activeController.abort()
  }
  const controller = new AbortController()
  activeController = controller

  loading.value = true
  errorMessage.value = ''
  try {
    const data = await fetchBooks(
      {
        category_id: appliedFilters.value.category_id,
        q: appliedFilters.value.q,
        statuses: appliedFilters.value.statuses,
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
    errorMessage.value = err.message || 'Không thể tải danh sách sách.'
  } finally {
    if (seq === requestSeq) {
      loading.value = false
      activeController = null
    }
  }
}

function submitSearch() {
  appliedFilters.value = {
    category_id: categoryFilter.value,
    q: keywordInput.value.trim(),
    statuses: [...statusSelection.value],
  }
  page.value = 1
  loadBooks()
}

function resetFilters() {
  categoryFilter.value = ''
  keywordInput.value = ''
  statusSelection.value = []
  appliedFilters.value = {
    category_id: '',
    q: '',
    statuses: [],
  }
  page.value = 1
  loadBooks()
}

function handleLimitChange() {
  page.value = 1
  loadBooks()
}

function goToPage(targetPage) {
  if (targetPage < 1 || targetPage > totalPages.value || targetPage === page.value) {
    return
  }
  page.value = targetPage
  loadBooks()
}

function openLightbox(book) {
  if (!book.cover_url) return
  lightboxBook.value = book
}

function closeLightbox() {
  lightboxBook.value = null
}

function handleKeydown(event) {
  if (event.key === 'Escape' && lightboxBook.value) {
    closeLightbox()
  }
}

function formatPublisherMeta(item) {
  const parts = []
  if (item.publisher) parts.push(item.publisher)
  if (item.publish_year) parts.push(String(item.publish_year))
  return parts.join(' · ')
}

onMounted(() => {
  document.addEventListener('keydown', handleKeydown)
  loadCategoryOptions()
  loadBooks()
})

onBeforeUnmount(() => {
  document.removeEventListener('keydown', handleKeydown)
  requestSeq++
  if (activeController) {
    activeController.abort()
    activeController = null
  }
})
</script>

<template>
  <section class="card">
    <div class="book-filter-head">
      <div>
        <h2 class="section-title">Danh sách sách</h2>
        <p class="section-desc">
          Tra cứu đầu sách theo thể loại, từ khóa và tình trạng còn/hết trong kho (tính cả phiếu quá hạn chưa trả vào số đang mượn).
        </p>
      </div>
      <button
        type="button"
        class="btn btn-primary"
        @click="router.push({ name: 'book-create' })"
      >
        + Thêm sách
      </button>
    </div>

    <form class="book-filter-form" @submit.prevent="submitSearch">
      <div class="book-filter-grid">
        <div class="filter-field">
          <label for="book-filter-category">Thể loại</label>
          <select id="book-filter-category" v-model="categoryFilter" class="input">
            <option value="">-- Chọn --</option>
            <option v-for="cat in categories" :key="cat.id" :value="String(cat.id)">
              {{ cat.name }} ({{ cat.code }})
            </option>
          </select>
        </div>

        <div class="filter-field filter-field-wide">
          <label for="book-filter-keyword">Từ khóa</label>
          <input
            id="book-filter-keyword"
            v-model="keywordInput"
            type="text"
            class="input"
            placeholder="Tìm theo tên sách, tác giả, ISBN hoặc nhà xuất bản..."
          />
        </div>
      </div>

      <div class="book-filter-bottom">
        <fieldset class="status-checkbox-group">
          <legend>Tình trạng</legend>
          <label class="checkbox-label">
            <input v-model="statusSelection" type="checkbox" value="available" />
            <span>Còn sách</span>
          </label>
          <label class="checkbox-label">
            <input v-model="statusSelection" type="checkbox" value="out_of_stock" />
            <span>Hết sách (đang được mượn hết)</span>
          </label>
        </fieldset>

        <div class="filter-actions">
          <button type="submit" class="btn btn-primary" :disabled="loading">Tìm kiếm</button>
          <button
            v-if="hasActiveFilter"
            type="button"
            class="btn btn-secondary"
            :disabled="loading"
            @click="resetFilters"
          >
            Xóa lọc
          </button>
        </div>
      </div>
    </form>

    <div v-if="errorMessage" class="alert alert-error" role="alert">
      {{ errorMessage }}
    </div>

    <template v-else>
      <div class="result-meta result-meta-bar">
        <span v-if="loading">Đang tải dữ liệu...</span>
        <span v-else>
          Số sách tìm thấy: <strong>{{ total }}</strong>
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
        <p style="margin: 0 0 8px; font-weight: 600">Không tìm thấy đầu sách nào phù hợp.</p>
        <p style="margin: 0; font-size: 0.9rem">
          Hãy thử điều chỉnh bộ lọc thể loại, tình trạng hoặc từ khóa tìm kiếm.
        </p>
      </div>

      <div v-else class="table-wrap">
        <table>
          <thead>
            <tr>
              <th style="width: 55px">STT</th>
              <th style="width: 72px">Ảnh bìa</th>
              <th>Tên sách</th>
              <th>Tác giả</th>
              <th>Thể loại</th>
              <th style="width: 90px">Vị trí</th>
              <th style="width: 85px">Số lượng</th>
              <th style="width: 95px">Đang mượn</th>
              <th style="width: 110px">Còn lại</th>
              <th style="width: 125px">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(item, idx) in items" :key="item.id">
              <td>{{ (page - 1) * limit + idx + 1 }}</td>
              <td>
                <button
                  v-if="item.cover_url"
                  type="button"
                  class="cover-thumb-btn"
                  :title="`Xem ảnh bìa cỡ lớn: ${item.name}`"
                  @click="openLightbox(item)"
                >
                  <img :src="item.cover_url" :alt="`Ảnh bìa ${item.name}`" class="cover-thumb" />
                </button>
                <div v-else class="cover-placeholder" aria-label="Không có ảnh bìa">Không ảnh</div>
              </td>
              <td>
                <div class="book-title">{{ item.name }}</div>
                <small v-if="item.isbn" class="book-submeta">ISBN {{ item.isbn }}</small>
                <small v-if="formatPublisherMeta(item)" class="book-submeta">
                  {{ formatPublisherMeta(item) }}
                </small>
              </td>
              <td>{{ item.author }}</td>
              <td>{{ item.category_name }}</td>
              <td><span class="nowrap">{{ item.shelf || '—' }}</span></td>
              <td>{{ item.quantity }}</td>
              <td>{{ item.borrowed_count }}</td>
              <td>
                <span v-if="item.available_count > 0" class="stock-pill stock-ok">
                  Còn {{ item.available_count }}
                </span>
                <span v-else class="stock-empty-wrap">
                  <span class="stock-pill stock-empty">Hết</span>
                  <small class="stock-zero">0 cuốn</small>
                </span>
              </td>
              <td>
                <div class="row-actions">
                  <button
                    type="button"
                    class="btn btn-sm btn-secondary"
                    disabled
                    title="Chức năng Sửa sách (No7) thuộc phạm vi T4"
                  >
                    Sửa
                  </button>
                  <button
                    type="button"
                    class="btn btn-sm btn-danger"
                    disabled
                    title="Chức năng Xóa sách thuộc phạm vi T4"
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

    <!-- Popup XEM ẢNH cỡ lớn theo đặc tả -->
    <div
      v-if="lightboxBook"
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cover-lightbox-title"
      @click.self="closeLightbox"
    >
      <div class="modal-card lightbox-card">
        <div class="lightbox-header">
          <h3 id="cover-lightbox-title" class="lightbox-title">{{ lightboxBook.name }}</h3>
          <button
            type="button"
            class="lightbox-close-icon"
            aria-label="Đóng xem ảnh"
            @click="closeLightbox"
          >
            ×
          </button>
        </div>
        <div class="lightbox-body">
          <img
            :src="lightboxBook.cover_url"
            :alt="`Ảnh bìa lớn ${lightboxBook.name}`"
            class="lightbox-image"
          />
        </div>
        <div class="actions">
          <button type="button" class="btn btn-secondary" @click="closeLightbox">Đóng</button>
        </div>
      </div>
    </div>
  </section>
</template>
