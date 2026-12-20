import { ref, watch, onBeforeUnmount } from 'vue'
import { useRoute } from 'vue-router'
import { loadHistory } from './services/history'

function formatDate(date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}
export function defaultFilters(now = new Date()) {
  const previous = new Date(now.getFullYear() - 1, now.getMonth(), 1)
  previous.setDate(Math.min(now.getDate(), new Date(now.getFullYear() - 1, now.getMonth() + 1, 0).getDate()))
  return { mode: 'book', book: '', reader: '', from: formatDate(previous), to: formatDate(now) }
}
export function readFilters(query) {
  const defaults = defaultFilters()
  return Object.fromEntries(Object.entries(defaults).map(([key, value]) => [key, query[key] ?? value]))
}
export function validateFilters(filters) {
  const errors = {}
  if (!['book', 'reader'].includes(filters.mode)) errors.mode = 'Kiểu hiển thị không hợp lệ.'
  for (const field of ['book', 'reader']) {
    if (typeof filters[field] !== 'string' || [...filters[field]].length > 100) errors[field] = 'Vui lòng nhập tối đa 100 ký tự.'
  }
  for (const field of ['from', 'to']) {
    const value = filters[field]
    const date = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(value + 'T00:00:00Z') : null
    if (!date || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value || value < '1000-01-01') errors[field] = 'Vui lòng nhập ngày hợp lệ.'
  }
  if (!errors.from && !errors.to && filters.from > filters.to) errors.from = 'Từ ngày phải trước hoặc bằng Đến ngày.'
  return errors
}
export function displayDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return '—'
  const date = new Date(value + 'T00:00:00Z')
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) return '—'
  const [year, month, day] = value.split('-')
  return [day, month, year].join('/')
}
export function statusText(item) {
  const label = statuses[item.status] || 'Chưa xác định'
  return ['overdue', 'returned_late'].includes(item.status)
    ? label + ' ' + item.late_days + ' ngày'
    : label
}
export function readerType(type) {
  return ({ 1: 'Giáo viên', 2: 'Sinh viên' })[type] || 'Chưa xác định'
}
export const statuses = { borrowing: 'Đang mượn', overdue: 'Quá hạn', returned: 'Đã trả', returned_late: 'Trả muộn' }

export function useHistoryData(detail = false) {
  const route = useRoute()
  const data = ref({ items: [], total: 0 })
  const loading = ref(false)
  const error = ref('')
  const errors = ref({})
  let controller
  async function reload() {
    controller?.abort()
    const current = new AbortController()
    controller = current
    const filters = readFilters(route.query)
    errors.value = validateFilters(filters)
    error.value = ''
    data.value = { items: [], total: 0 }
    loading.value = false
    if (detail) {
      const selectors = ['book_id', 'user_id'].filter(key => route.query[key] !== undefined)
      if (selectors.length !== 1 || !/^[1-9]\d*$/.test(String(route.query[selectors[0]]))
        || Array.isArray(route.query[selectors[0]])) {
        errors.value.id = 'Vui lòng chọn đúng một sách hoặc bạn đọc hợp lệ.'
      } else {
        filters[selectors[0]] = route.query[selectors[0]]
      }
    }
    if (Object.keys(errors.value).length) {
      error.value = 'Vui lòng kiểm tra thông tin tìm kiếm.'
      return
    }
    loading.value = true
    try {
      const result = await loadHistory(filters, current.signal)
      if (current.signal.aborted || controller !== current) return
      data.value = result
    }
    catch (failure) {
      if (current.signal.aborted || controller !== current) return
      error.value = failure.message
      errors.value = failure.errors || {}
    } finally {
      if (!current.signal.aborted && controller === current) loading.value = false
    }
  }
  watch(() => route.fullPath, reload, { immediate: true })
  onBeforeUnmount(() => controller?.abort())
  return { data, loading, error, errors, reload }
}
