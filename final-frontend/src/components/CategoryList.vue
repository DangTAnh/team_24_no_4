<script setup>
import { onMounted, ref, watch } from 'vue'
import { fetchCategories } from '../api/categories'

const props = defineProps({
  reloadTrigger: {
    type: Number,
    default: 0,
  },
})

const emit = defineEmits(['go-create'])

const searchInput = ref('')
const activeQuery = ref('')
const page = ref(1)
const limit = ref(10)

const items = ref([])
const total = ref(0)
const totalPages = ref(1)
const loading = ref(false)
const errorMessage = ref('')

async function loadCategories() {
  loading.value = true
  errorMessage.value = ''
  try {
    const data = await fetchCategories({
      q: activeQuery.value,
      page: page.value,
      limit: limit.value,
    })
    items.value = data.items || []
    total.value = data.total ?? 0
    totalPages.value = data.total_pages ?? 1
    page.value = data.page ?? 1
  } catch (err) {
    items.value = []
    total.value = 0
    totalPages.value = 1
    errorMessage.value = err.message || 'Không thể tải danh sách thể loại.'
  } finally {
    loading.value = false
  }
}

function submitSearch() {
  activeQuery.value = searchInput.value.trim()
  page.value = 1
  loadCategories()
}

function resetSearch() {
  searchInput.value = ''
  activeQuery.value = ''
  page.value = 1
  loadCategories()
}

function handleLimitChange() {
  page.value = 1
  loadCategories()
}

function goToPage(targetPage) {
  if (targetPage < 1 || targetPage > totalPages.value || targetPage === page.value) {
    return
  }
  page.value = targetPage
  loadCategories()
}

watch(
  () => props.reloadTrigger,
  () => {
    loadCategories()
  },
)

onMounted(() => {
  loadCategories()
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

      <button type="button" class="btn btn-primary" @click="emit('go-create')">
        + Thêm thể loại
      </button>
    </div>

    <div v-if="errorMessage" class="alert alert-error" role="alert">
      {{ errorMessage }}
    </div>

    <template v-else>
      <div class="result-meta" style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px">
        <span v-if="loading">Đang tải dữ liệu...</span>
        <span v-else>
          Số thể loại tìm thấy: <strong>{{ total }}</strong>
          <template v-if="activeQuery">
            (từ khóa "<strong>{{ activeQuery }}</strong>")
          </template>
        </span>

        <label style="display: inline-flex; align-items: center; gap: 6px; font-size: 0.88rem">
          <span>Hiển thị:</span>
          <select
            v-model.number="limit"
            class="input"
            style="width: auto; padding: 4px 8px"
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
  </section>
</template>
