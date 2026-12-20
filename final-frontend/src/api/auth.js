import { request } from '../services/api'

const sessionUrl = '/api/auth/session.php'

export function getSession() {
  return request(sessionUrl)
}

export function login(login, password) {
  return request(sessionUrl, {
    method: 'POST',
    body: JSON.stringify({ login, password }),
  })
}

export function logout() {
  return request(sessionUrl, { method: 'DELETE' })
}
