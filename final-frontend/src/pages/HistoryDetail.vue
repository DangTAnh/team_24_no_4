<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { readFilters, useHistoryData, readerType, displayDate, statusText } from '../history'
const route = useRoute()
const { data, loading, error, errors, reload } = useHistoryData(true)
const byBook = computed(() => route.query.book_id !== undefined)
const back = computed(() => ({ name: 'history', query: readFilters(route.query) }))
const context = computed(() => {
  const first = data.value.items[0]
  if (!first) return ''
  return byBook.value ? first.book_name : [first.user_code, first.reader_name].filter(Boolean).join(' – ')
})
</script>

<template>
  <section class="panel">
    <div class="detail-heading"><h1>Chi tiết lịch sử mượn</h1><RouterLink class="button" :to="back">Quay lại</RouterLink></div>
    <p v-if="context" class="detail-context">{{ context }}</p>
    <p class="period">Ngày mượn từ {{ displayDate(readFilters(route.query).from) }} đến {{ displayDate(readFilters(route.query).to) }}</p>
    <p class="count" aria-live="polite">Số phiếu mượn: <strong>{{ loading || error ? '—' : data.total }}</strong></p>
    <div v-if="loading" class="notice" role="status">Đang tải chi tiết…</div>
    <div v-else-if="error" class="notice error" role="alert"><p>{{ error }}</p><p v-for="(message, field) in errors" :key="field">{{ message }}</p><button type="button" @click="reload">Thử lại</button></div>
    <div v-else-if="data.total === 0" class="notice" role="status">Không tìm thấy phiếu mượn phù hợp.</div>
    <div v-else class="table-scroll"><table>
      <thead><tr><th>{{ byBook ? 'Bạn đọc' : 'Sách' }}</th><th v-if="byBook">Loại</th><th>Ngày mượn</th><th>Hạn trả</th><th>Ngày trả</th><th class="number">Gia hạn</th><th>Tình trạng</th></tr></thead>
      <tbody><tr v-for="item in data.items" :key="item.id">
        <td class="item-name">{{ byBook ? ((item.user_code || 'Chưa cấp mã') + ' – ' + (item.reader_name || 'Chưa có tên')) : (item.book_name || 'Chưa có tên sách') }}</td>
        <td v-if="byBook">{{ readerType(item.reader_type) }}</td>
        <td class="date">{{ displayDate(item.borrowed_date) }}</td><td class="date">{{ displayDate(item.return_plan_date) }}</td><td class="date">{{ displayDate(item.return_actual_date) }}</td><td class="number">{{ item.renew_count }}</td>
        <td><span class="status" :class="item.status">{{ statusText(item) }}</span></td>
      </tr></tbody>
    </table></div>
  </section>
</template>
