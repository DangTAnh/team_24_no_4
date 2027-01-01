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
  <section class="blk">
    <div class="blk-header">
      <div>
        <h2 class="blk-title">SÁCH › TÌM KIẾM</h2>
        <p class="blk-subtitle">
          Lọc theo thể loại, từ khóa và tình trạng còn/hết trong kho (tính cả phiếu quá hạn chưa trả vào số đang mượn).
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

    <form class="form-stack" @submit.prevent="submitSearch">
      <div class="fr">
        <label for="book-filter-category">Thể loại</label>
        <div class="ctl">
          <select id="book-filter-category" v-model="categoryFilter" class="input">
            <option value="">-- Chọn --</option>
            <option v-for="cat in categories" :key="cat.id" :value="String(cat.id)">
              {{ cat.name }} ({{ cat.code }})
            </option>
          </select>
        </div>
      </div>

      <div class="fr">
        <label for="book-filter-keyword">Từ khóa</label>
        <div class="ctl">
          <input
            id="book-filter-keyword"
            v-model="keywordInput"
            type="text"
            class="input input-wide"
            placeholder="Tìm theo tên sách, tác giả, ISBN hoặc nhà xuất bản..."
          />
        </div>
      </div>

      <div class="fr">
        <span class="fr-label">Tình trạng</span>
        <div class="ctl">
          <div class="ctl-inline">
            <label class="opt">
              <input v-model="statusSelection" type="checkbox" value="available" />
              <span>Còn sách</span>
            </label>
            <label class="opt">
              <input v-model="statusSelection" type="checkbox" value="out_of_stock" />
              <span>Hết sách (đang được mượn hết)</span>
            </label>
          </div>
        </div>
      </div>

      <div class="btns">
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
    </form>

    <div v-if="errorMessage" class="alert alert-error" role="alert" style="margin-top: 14px">
      {{ errorMessage }}
    </div>

    <template v-else>
      <div class="cnt-row">
        <p class="count-text">
          <span v-if="loading">Đang tải dữ liệu...</span>
          <span v-else>Số sách tìm thấy: <strong>{{ total }}</strong></span>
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
        <p style="margin: 0 0 6px; font-weight: 600">Không tìm thấy đầu sách nào phù hợp.</p>
        <p style="margin: 0; font-size: 13px">
          Hãy thử điều chỉnh bộ lọc thể loại, tình trạng hoặc từ khóa tìm kiếm.
        </p>
      </div>

      <div v-else class="table-wrap">
        <table class="lst">
          <thead>
            <tr>
              <th style="width: 50px">STT</th>
              <th style="width: 68px">Ảnh bìa</th>
              <th class="book-col-name">Tên sách</th>
              <th class="book-col-author">Tác giả</th>
              <th class="book-col-category">Thể loại</th>
              <th style="width: 78px">Vị trí</th>
              <th class="num" style="width: 82px">Số lượng</th>
              <th class="num" style="width: 92px">Đang mượn</th>
              <th style="width: 105px">Còn lại</th>
              <th style="width: 118px">Thao tác</th>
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
              <td class="num">{{ item.quantity }}</td>
              <td class="num">{{ item.borrowed_count }}</td>
              <td>
                <span v-if="item.available_count > 0" class="tg ok">
                  Còn {{ item.available_count }}
                </span>
                <span v-else class="stock-empty-wrap">
                  <span class="tg qh">Hết</span>
                  <small class="stock-zero">0 cuốn</small>
                </span>
              </td>
              <td class="act">
                <div class="row-actions">
                  <button
                    type="button"
                    class="btn btn-sm"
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

    <!-- Popup XEM ẢNH cỡ lớn theo đặc tả -->
    <div
      v-if="lightboxBook"
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cover-lightbox-title"
      @click.self="closeLightbox"
    >
      <div class="dlg dlg-lightbox">
        <div class="dlg-h">
          <span id="cover-lightbox-title">{{ lightboxBook.name }}</span>
          <button type="button" class="x" aria-label="Đóng xem ảnh" @click="closeLightbox">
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
        <div class="btns actions-end">
          <button type="button" class="btn btn-secondary" @click="closeLightbox">Đóng</button>
        </div>
      </div>
    </div>
  </section>
</template>
