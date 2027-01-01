import { request } from '../services/api'

const API_BASE = import.meta.env.VITE_API_BASE || ''

export function fetchBooks(
  { category_id = '', q = '', statuses = [], page = 1, limit = 10 } = {},
  options = {},
) {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  })
  if (category_id !== '' && category_id !== null && category_id !== undefined) {
    params.set('category_id', String(category_id))
  }
  if (q !== '') {
    params.set('q', q)
  }
  if (Array.isArray(statuses) && statuses.length === 1) {
    params.set('status', statuses[0])
  } else if (typeof statuses === 'string' && statuses !== '' && statuses !== 'all') {
    params.set('status', statuses)
  }

  return request(`/api/books/index.php?${params.toString()}`, {
    method: 'GET',
    ...options,
  })
}

export function validateBook(payload) {
  return request('/api/books/index.php?validate_only=1', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function createBook(payload) {
  return request('/api/books/index.php', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function uploadBookCover(file, { validateOnly = false } = {}) {
  const formData = new FormData()
  formData.append('cover', file)

  const query = validateOnly ? '?validate_only=1' : ''
  const response = await fetch(`${API_BASE}/api/books/cover.php${query}`, {
    method: 'POST',
    credentials: 'include',
    body: formData,
  })

  const payload = await response.json().catch(() => ({
    success: false,
    message: 'Phản hồi từ máy chủ không đúng định dạng JSON.',
  }))

  if (!response.ok || payload.success === false) {
    if (response.status === 401 || response.status === 403) {
      window.dispatchEvent(new Event('access-denied'))
    }
    const error = new Error(payload.message || 'Không thể tải ảnh bìa lên máy chủ.')
    error.status = response.status
    error.errors = payload.errors || {}
    throw error
  }

  return payload.data
}

export function deleteUnusedBookCover(filename) {
  const params = new URLSearchParams({ filename: String(filename) })
  return request(`/api/books/cover.php?${params.toString()}`, {
    method: 'DELETE',
  })
}
