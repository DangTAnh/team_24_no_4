import { request } from './api'

export async function getHistory(query, signal) {
  const search = new URLSearchParams(query).toString()
  const data = await request(`/api/loans/history.php?${search}`, { method: 'GET', signal })
  if (!Array.isArray(data?.items) || !Number.isInteger(data?.total)) {
    throw new Error('Dữ liệu lịch sử mượn không đúng định dạng.')
  }
  return data
}
