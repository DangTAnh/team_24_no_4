# Team 24 · No4 — Quản lý thư viện

Đồ án cuối kỳ xây dựng hệ thống quản lý thư viện cho thủ thư và bạn đọc. Bạn đọc tra cứu sách trên web, mượn và trả sách tại quầy, rồi theo dõi hoặc gia hạn phiếu của mình trên hệ thống.

## Phạm vi chức năng

| Vai trò | Chức năng |
| --- | --- |
| **Thủ thư (Admin)** | Quản lý thể loại, sách và bạn đọc. Lập phiếu mượn, ghi nhận trả sách, gia hạn, tra cứu lịch sử và theo dõi phiếu sắp đến hạn hoặc quá hạn. |
| **Bạn đọc (User)** | Đăng ký và kích hoạt qua email, quản lý hồ sơ, tìm sách còn trong kho, xem sách đang mượn và lịch sử đã trả, tự gia hạn phiếu đủ điều kiện. |

### Quy định mượn và gia hạn

| Loại bạn đọc | Số cuốn mượn cùng lúc | Thời hạn mượn | Gia hạn |
| --- | ---: | ---: | --- |
| Sinh viên | 5 | 14 ngày | Thêm 7 ngày, tối đa 1 lần mỗi phiếu |
| Giáo viên | 10 | 30 ngày | Thêm 7 ngày, tối đa 1 lần mỗi phiếu |

- Số sách còn lại bằng tổng số cuốn trừ số phiếu chưa trả. Khi lập phiếu, API kiểm tra lại tồn kho trong giao dịch để chỉ một yêu cầu thành công nếu hai thủ thư cùng cho mượn cuốn cuối.
- Bạn đọc phải có tài khoản hoạt động, còn lượt mượn, không có sách quá hạn và chưa mượn đầu sách đang chọn. Phiếu được gia hạn khi chưa trả, chưa quá hạn và còn lượt gia hạn.
- API kiểm tra vai trò và quyền sở hữu phiếu. Luồng tài khoản gửi email thật theo yêu cầu của đề.

## Công nghệ

- **Backend (`final-api`)** dùng bộ khung PHP của giảng viên để kết nối cơ sở dữ liệu và cung cấp API JSON.
- **Frontend (`final-frontend`)** dùng Vue và gọi `final-api`.
- Phiên bản theo tài liệu môn học gồm **PHP 8.6.x**, **Vue 3.5.x** và **Node.js 26.x LTS**. SQL tạo bảng và dữ liệu mẫu đi kèm để kiểm thử.

## Phân công và tiến độ

Mỗi người phụ trách trọn phần việc của mình từ cơ sở dữ liệu, API đến giao diện.

| Phần việc | Tuần 2 (T2) | Tuần 4 (T4) | Tuần 5 (T5) |
| --- | --- | --- | --- |
| **A · Tài khoản và bạn đọc** | Đăng nhập, đăng xuất, phân quyền phía server, khung trang chủ | Quản lý và thêm bạn đọc, đăng ký, kích hoạt, quên hoặc đặt lại mật khẩu, gửi email thật | Hồ sơ bạn đọc |
| **B · Kho sách và tra cứu** | Tìm kiếm và thêm thể loại | Sửa thể loại, tìm kiếm, thêm và sửa sách | Sửa thông tin bạn đọc, tra cứu sách cho bạn đọc |
| **C · Mượn, trả và gia hạn** | Lịch sử mượn theo sách hoặc bạn đọc | Lập phiếu mượn, sổ cái mượn–trả, gia hạn và lọc phiếu quá hạn | Sách của tôi và tổng quan trên trang chủ thủ thư |

Phần nâng cao gồm tác vụ định kỳ xóa tài khoản chưa kích hoạt, cửa sổ chi tiết sách hoặc lịch sử mượn và xem ảnh bìa lớn.

## Nghiệm thu

Demo luồng **bạn đọc → tra cứu sách → lập phiếu mượn → gia hạn → trả → cập nhật kho và lịch sử**. Kiểm thử mượn cuốn cuối đồng thời, phiếu quá hạn, gia hạn sai điều kiện hoặc gia hạn phiếu của người khác, và thao tác trả lặp.

Hồ sơ cuối kỳ gồm mã nguồn, SQL và dữ liệu mẫu, hướng dẫn cài đặt và tài khoản demo, checklist chức năng, kết quả kiểm thử, báo cáo và đóng góp từng thành viên.

## Chạy bản T2 trên máy cá nhân

Tạo cơ sở dữ liệu MySQL trống tên `library_db`. Từ thư mục gốc của repo, mở MySQL bằng `mysql -u root -p library_db` rồi chạy lần lượt các lệnh sau một lần.

```sql
SOURCE database/auth.sql
SOURCE database/catalog.sql
SOURCE database/seed_auth.sql
SOURCE database/seed_catalog.sql
```

PHP cần bật `pdo_mysql` và `mbstring`. API mặc định kết nối `127.0.0.1:3306` bằng `root` với mật khẩu trống. Có thể đặt các biến môi trường `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER` và `DB_PASS` trước khi chạy PHP.

Chạy `php -S 127.0.0.1:8000 -t final-api` từ thư mục gốc. Trong terminal thứ hai, chạy `npm ci --prefix final-frontend`, sau đó chạy `npm run dev --prefix final-frontend` và mở [trang đăng nhập](http://localhost:5173).

| Tài khoản demo | Vai trò hoặc trạng thái | ID |
| --- | --- | --- |
| `admin001` | Thủ thư | 1 |
| `an@example.com`, `nam@example.com` | Sinh viên | 13001, 13003 |
| `ha@example.com` | Giáo viên | 13002 |
| `locked@example.com`, `pending@example.com` | Bị khóa, chờ kích hoạt | 13004, 13005 |

Mật khẩu demo là `Library24!`. Chạy các lệnh sau từ thư mục gốc với cơ sở dữ liệu thử nghiệm đã nạp dữ liệu mẫu.

- `php tests/account.php` kiểm tra ưu tiên email bạn đọc và khóa tài khoản giữa phiên. Test tạo tài khoản tạm trong giao dịch rồi rollback. Dùng cùng cấu hình DB với API.
- `node tests/auth.mjs` kiểm tra API đăng nhập, phân quyền và đăng xuất khi PHP đang chạy.
- `node final-frontend/tests/auth.spec.mjs` kiểm tra biểu mẫu và chuyển vai trò giữa hai tab khi PHP và Vite đang chạy. Cài Chromium một lần bằng `node final-frontend/node_modules/playwright/cli.js install chromium --only-shell`.

Các API cần phiên đăng nhập nạp `final-api/helpers/auth.php`, gọi `start_auth_session()` rồi dùng `require_admin()` cho thủ thư hoặc `require_role('user')` cho bạn đọc. Hàm trả về tài khoản đã xác thực để lấy ID phía server.

## No13 — Lịch sử mượn (bản tích hợp local)

Sau bốn file SQL A/B ở hướng dẫn trên, trên database demo mới chạy thêm lần lượt:

```sql
SOURCE database/loans.sql
SOURCE database/seed_loans.sql
```

Seed tích hợp chỉ thêm11 phiếu, dùng sách1–3 theo ISBN trong12 sách mẫu B, bạn đọc13001–13003 và thủ thư1 của A; không tạo/ALTER bảng A/B. Seed kiểm thử độc lập được giữ ngoài bản bàn giao; database chung chỉ dùng seed tích hợp. Đọc `database/tests/no13/README.md` trước khi import.

Đăng nhập thủ thư rồi chọn **Lịch sử mượn**. No13 mặc định theo sách trong12 tháng gần nhất, có tìm theo sách/ISBN và mã/tên bạn đọc, đổi chế độ giữ bộ lọc. Chi tiết là trang riêng, không phải popup nâng cao. Route hash `/lich-su-muon` và `/lich-su-muon/chi-tiet` dùng chung header/auth của ứng dụng; mục Thể loại vẫn giữ luồng hiện có.

API GET `/api/loans/history.php` dùng các tham số `mode`, `book`, `reader`, `from`, `to`; Chi tiết thêm đúng một `book_id` hoặc `user_id`. Chưa đăng nhập401, sai vai trò403, thành công200, đầu vào sai422. API chỉ đọc dữ liệu. Frontend gọi service chung với URL tương đối, không cần fixture. Chọn DB bằng biến môi trường DB_NAME; không sửa cấu hình DB chung để dùng database thử.

### Kiểm thử hồi quy No13

Khi API và Vite đang chạy trên database thử có seed chung, cung cấp `TEST_ADMIN_LOGIN`, `TEST_READER_LOGIN`, `TEST_PASSWORD` qua biến môi trường rồi chạy `node final-frontend/tests/history.spec.mjs`. Không ghi thông tin đăng nhập vào script hoặc commit file môi trường.

Script dùng Playwright chung. Mặc định dùng Chromium đã cài theo hướng dẫn phía trên; có thể đặt `PLAYWRIGHT_CHROMIUM_EXECUTABLE` để chọn trình duyệt đã cài. `TEST_BASE_URL` tùy chỉnh địa chỉ Vite; `TEST_OUTPUT_DIR` tùy chọn thư mục ngoài repository để lưu kết quả. Các kịch bản kiểm tra ngày sai/đổi chế độ, giữ draft, Back/Forward/hash, khôi phục phiên và 401/403 khi đổi vai trò giữa hai tab.
