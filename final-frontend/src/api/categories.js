const API_BASE = import.meta.env.VITE_API_BASE || ''

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  })

  const payload = await response.json().catch(() => ({
    success: false,
    message: 'Phản hồi từ máy chủ không đúng định dạng JSON.',
  }))

  if (!response.ok || payload.success === false) {
    const error = new Error(payload.message || 'Đã xảy ra lỗi khi gọi API.')
    error.status = response.status
    error.errors = payload.errors || {}
    throw error
  }

  return payload.data
}

export function getSession() {
  return request('/api/auth/session.php', { method: 'GET' })
}

export function switchDemoRole(role) {
  return request('/api/auth/session.php', {
    method: 'POST',
    body: JSON.stringify({ role }),
  })
}

export function logoutDemo() {
  return request('/api/auth/session.php', { method: 'DELETE' })
}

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
