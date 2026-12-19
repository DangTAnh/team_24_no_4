<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { readFilters, validateFilters, useHistoryData, readerType, displayDate } from '../history'

const route = useRoute()
const router = useRouter()
const filters = reactive(readFilters(route.query))
const localErrors = ref({})
const { data, loading, error, errors, reload } = useHistoryData()
watch(() => route.query, (query, previousQuery) => {
  const applied = readFilters(query)
  const previous = readFilters(previousQuery)
  const modeOnlyChange = ['book', 'reader', 'from', 'to'].every(key => applied[key] === previous[key])
  if (modeOnlyChange) filters.mode = applied.mode
  else Object.assign(filters, applied)
  localErrors.value = {}
})
const fieldErrors = computed(() => ({ ...errors.value, ...localErrors.value }))
const byBook = computed(() => readFilters(route.query).mode === 'book')
const hasLocalErrors = computed(() => Object.keys(localErrors.value).length > 0)
async function search() {
  localErrors.value = validateFilters(filters)
  if (hasLocalErrors.value) return
  const query = Object.fromEntries(Object.entries(filters).map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value]))
  if (JSON.stringify(query) === JSON.stringify(route.query)) await reload()
  else await router.push({ name: 'history', query })
}
function changeMode(event) {
  localErrors.value = validateFilters(filters)
  if (hasLocalErrors.value) {
    event.target.value = readFilters(route.query).mode
    return
  }
  const query = { ...readFilters(route.query), mode: event.target.value }
  router.push({ name: 'history', query })
}
function detailLink(item) {
  return { name: 'history-detail', query: { ...readFilters(route.query),
    ...(byBook.value ? { book_id: item.book_id } : { user_id: item.user_id }) } }
}
</script>

<template>
  <section class="panel">
    <h1>Lịch sử mượn</h1>
    <form class="filters" novalidate @submit.prevent="search">
      <div class="field"><label for="book">Sách</label><div><input id="book" v-model="filters.book" type="text" maxlength="100" placeholder="Tên sách hoặc ISBN" :aria-invalid="!!fieldErrors.book" aria-describedby="book-error"><p v-if="fieldErrors.book" id="book-error" class="field-error">{{ fieldErrors.book }}</p></div></div>
      <div class="field"><label for="reader">Bạn đọc</label><div><input id="reader" v-model="filters.reader" type="text" maxlength="100" placeholder="Mã hoặc tên bạn đọc" :aria-invalid="!!fieldErrors.reader" aria-describedby="reader-error"><p v-if="fieldErrors.reader" id="reader-error" class="field-error">{{ fieldErrors.reader }}</p></div></div>
      <div class="field"><label for="from">Từ ngày</label><div><input id="from" v-model="filters.from" type="date" :aria-invalid="!!fieldErrors.from" aria-describedby="from-error"><p v-if="fieldErrors.from" id="from-error" class="field-error">{{ fieldErrors.from }}</p></div></div>
      <div class="field"><label for="to">Đến ngày</label><div><input id="to" v-model="filters.to" type="date" :aria-invalid="!!fieldErrors.to" aria-describedby="to-error"><p v-if="fieldErrors.to" id="to-error" class="field-error">{{ fieldErrors.to }}</p></div></div>
      <div class="form-actions"><button class="primary" type="submit">Tìm kiếm</button></div>
    </form>
    <div class="results-heading">
      <p aria-live="polite">{{ byBook ? 'Số đầu sách có lượt mượn' : 'Số bạn đọc có lượt mượn' }}: <strong>{{ loading || error || hasLocalErrors ? '—' : data.total }}</strong></p>
      <label for="mode">Hiển thị <select id="mode" :value="readFilters(route.query).mode" @change="changeMode"><option value="book">Theo sách</option><option value="reader">Theo bạn đọc</option></select></label>
    </div>
    <div v-if="hasLocalErrors" class="notice error" role="alert">Vui lòng kiểm tra thông tin tìm kiếm.</div>
    <div v-else-if="loading" class="notice" role="status">Đang tải lịch sử mượn…</div>
    <div v-else-if="error" class="notice error" role="alert"><p>{{ error }}</p><button type="button" @click="reload">Thử lại</button></div>
    <div v-else-if="data.total === 0" class="notice" role="status">Không tìm thấy lịch sử mượn phù hợp.</div>
    <div v-else class="table-scroll" :aria-busy="loading">
      <table>
        <thead><tr><th>{{ byBook ? 'Tên sách' : 'Mã – tên bạn đọc' }}</th><th>{{ byBook ? 'Thể loại' : 'Loại' }}</th><th class="number">Số lượt mượn</th><th class="number">Đang mượn</th><th class="number">Số lần trả muộn</th><th>Lần mượn gần nhất</th><th>Thao tác</th></tr></thead>
        <tbody><tr v-for="item in data.items" :key="byBook ? item.book_id : item.user_id">
          <td class="item-name">{{ byBook ? (item.book_name || 'Chưa có tên sách') : ((item.user_code || 'Chưa cấp mã') + ' – ' + (item.reader_name || 'Chưa có tên')) }}</td>
          <td>{{ byBook ? (item.category_name || 'Chưa phân loại') : readerType(item.reader_type) }}</td>
          <td class="number">{{ item.loan_count }}</td><td class="number">{{ item.borrowing_count }}</td><td class="number">{{ item.late_return_count }}</td><td class="date">{{ displayDate(item.latest_borrowed_date) }}</td>
          <td><RouterLink class="button" :to="detailLink(item)">Chi tiết</RouterLink></td>
        </tr></tbody>
      </table>
    </div>
  </section>
</template>
