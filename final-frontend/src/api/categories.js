import { request } from '../services/api'

export function fetchCategories({ q = '', page = 1, limit = 10 } = {}) {
  const params = new URLSearchParams({
    q,
    page: String(page),
    limit: String(limit),
  })
  return request(`/api/categories/index.php?${params.toString()}`, { method: 'GET' })
}

export function validateCategory(payload) {
  return request('/api/categories/index.php?validate_only=1', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function createCategory(payload) {
  return request('/api/categories/index.php', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}
