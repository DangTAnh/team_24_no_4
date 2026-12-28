import { request } from './api'

const url = '/api/loans/create.php'

/** action: 'readers' | 'books'. */
export async function searchLoanOptions(action, q, signal) {
  const data = await request(`${url}?${new URLSearchParams({ action, q })}`, { method: 'GET', signal })
  if (!Array.isArray(data?.items) || !Number.isInteger(data?.total)) {
    throw new Error('Dữ liệu tìm kiếm không đúng định dạng.')
  }
  return data
}

// Chỉ gửi bốn trường API nhận; ngày mượn, thủ thư, hạn mức và tồn kho do server quyết định.
const body = ({ user_id, book_id, return_plan_date, description }) =>
  JSON.stringify({ user_id, book_id, return_plan_date, description })

export function confirmLoan(loan, signal) {
  return request(`${url}?validate_only=1`, { method: 'POST', body: body(loan), signal })
}

export async function createLoan(loan) {
  const data = await request(url, { method: 'POST', body: body(loan) })
  // Không có mã phiếu thì không được coi là đã lưu.
  if (!Number.isInteger(data?.id)) throw new Error('Phản hồi lưu phiếu không đúng định dạng.')
  return data
}
