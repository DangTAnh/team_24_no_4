# Kiểm thử No13 trên dữ liệu chung

Tạo database kiểm thử mới và import lần lượt:

1. `database/auth.sql`
2. `database/catalog.sql`
3. `database/seed_auth.sql`
4. `database/seed_catalog.sql`
5. `database/loans.sql`
6. `database/seed_loans.sql`

Chỉ chạy một lần trên database mới, không import lại vào database đang sử dụng. Chọn database qua DB_NAME khi chạy PHP, không sửa cấu hình chung.

Seed tích hợp chỉ thêm 11 phiếu, không tạo/ALTER bảng A/B. Sách 1/2/3 ánh xạ theo ISBN; bạn đọc 13001–13003, thủ thư 1. Sách có lần lượt 5/4/6 cuốn, số chưa trả 2/2/1. Ngày tương đối theo CURRENT_DATE. Bộ seed kiểm thử độc lập không đi kèm bản bàn giao này.

`queries.sql` chứa truy vấn đối chiếu tổng hợp/Chi tiết. Chọn database kiểm thử trước khi chạy. Các biến `@no13_from`, `@no13_to`, `@no13_book`, `@no13_reader` điều khiển bộ lọc; mặc định 12 tháng. Đặt đúng một `@no13_book_id` hoặc `@no13_user_id` để xem Chi tiết. Không có kết quả thì trả 0 dòng.

Smoke test: khách GET /api/loans/history.php nhận 401; bạn đọc đăng nhập thật nhận 403; thủ thư nhận 200. Kiểm tra hai chế độ, Chi tiết, bộ lọc/ngày, menu Lịch sử mượn và build frontend. Không tạo session bằng tay hoặc dùng dữ liệu viết cứng thay API.
