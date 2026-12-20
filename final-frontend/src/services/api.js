const API_BASE = import.meta.env.VITE_API_BASE || ''

export async function request(path, options = {}) {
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
    const accessDenied = response.status === 401 || response.status === 403
    if (accessDenied && path !== '/api/auth/session.php') {
      window.dispatchEvent(new Event('access-denied'))
    }
    const error = new Error(payload.message || 'Đã xảy ra lỗi khi gọi API.')
    error.status = response.status
    error.errors = payload.errors || {}
    throw error
  }

  return payload.data
}
