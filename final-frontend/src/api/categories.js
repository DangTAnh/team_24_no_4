import { request } from '../services/api'

export function fetchCategories({ q = '', page = 1, limit = 10 } = {}, options = {}) {
  const params = new URLSearchParams({
    q,
    page: String(page),
    limit: String(limit),
  })
  return request(`/api/categories/index.php?${params.toString()}`, {
    method: 'GET',
    ...options,
  })
}

export function fetchAllCategories(options = {}) {
  return request('/api/categories/index.php?all=1', {
    method: 'GET',
    ...options,
  })
}

export function fetchCategoryById(id, options = {}) {
  const params = new URLSearchParams({ id: String(id) })
  return request(`/api/categories/index.php?${params.toString()}`, {
    method: 'GET',
    ...options,
  })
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

export function validateCategoryUpdate(id, payload) {
  const params = new URLSearchParams({ id: String(id), validate_only: '1' })
  return request(`/api/categories/index.php?${params.toString()}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export function updateCategory(id, payload) {
  const params = new URLSearchParams({ id: String(id) })
  return request(`/api/categories/index.php?${params.toString()}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export function deleteCategory(id) {
  const params = new URLSearchParams({ id: String(id) })
  return request(`/api/categories/index.php?${params.toString()}`, {
    method: 'DELETE',
  })
}
