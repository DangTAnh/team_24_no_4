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

## No11 — Lập phiếu mượn

Thủ thư đăng nhập, bấm **Mượn sách** (route `#/muon-sach`) và đi qua ba bước **Nhập thông tin → Xác nhận → Hoàn tất**. Ngày mượn do server quyết định; hạn mức và số ngày mượn đọc từ bảng `loan_rules`. Khách hoặc bạn đọc mở URL này được đưa về màn hình đăng nhập. Nút **Về Sổ cái** tạm khóa vì No12 chưa được triển khai.

### Database thử No11

No11 không thêm bảng mới. Tạo một database riêng, tên kết thúc bằng `_test`. Từ thư mục gốc của repo:

```sh
mysql -u root -p -e "CREATE DATABASE library_no11_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
mysql -u root -p --default-character-set=utf8mb4 library_no11_test
```

```sql
SOURCE database/auth.sql
SOURCE database/catalog.sql
SOURCE database/seed_auth.sql
SOURCE database/seed_catalog.sql
SOURCE database/loans.sql
SOURCE database/seed_loans.sql
SOURCE database/tests/no11/fixtures.sql
```

Cần đủ cả bảy file: kiểm thử trình duyệt dùng sách của seed T2 để có hơn 20 kết quả tìm kiếm.

Ngày trong `fixtures.sql` tính theo ngày nạp. Trước buổi demo vào ngày khác, chạy hai lệnh sau **chỉ trên database thử** (lệnh đầu xóa phiếu của các bạn đọc thử 14001–14010):

```sql
DELETE FROM book_transactions WHERE user_id BETWEEN 14001 AND 14010;
SOURCE database/tests/no11/fixtures.sql
```

### Chạy ứng dụng

Terminal thứ nhất (PowerShell; thêm `$env:DB_PASS` nếu MySQL có mật khẩu):

```powershell
$env:DB_NAME='library_no11_test'; php -S 127.0.0.1:8000 -t final-api
```

Terminal thứ hai:

```powershell
npm ci --prefix final-frontend
npm run dev --prefix final-frontend
```

Mở http://localhost:5173. API chỉ nhận request từ cổng 5173 hoặc 4173.

### Demo

Đăng nhập `admin_no11`, mật khẩu demo `Library24!`.

| Tình huống | Bạn đọc | Sách | Kết quả mong đợi |
| --- | --- | --- | --- |
| Sinh viên mượn được | `N11SV01` | Sách thử còn nhiều cuốn | Hạn trả mặc định sau 14 ngày |
| Giáo viên mượn được | `N11GV02` | Sách thử còn nhiều cuốn | Hạn trả mặc định sau 30 ngày |
| Có sách quá hạn | `N11SV05` | Sách bất kỳ | Bị từ chối |
| Đủ hạn mức | `N11SV07` hoặc `N11GV09` | Sách thử đã trả đủ | Bị từ chối |
| Trùng đầu sách | `N11SV10` | Sách thử còn nhiều cuốn | Bị từ chối |
| Cuốn cuối | `N11SV01`, rồi `N11GV02` | Sách thử còn đúng một cuốn | Người sau không còn chọn được sách này |

Tài khoản bị khóa, chờ kích hoạt và sách đã hết không xuất hiện trong danh sách chọn. Seed T2 cố ý cho các bạn đọc đang hoạt động có phiếu quá hạn (dữ liệu demo No13), nên dùng bạn đọc thử ở bảng trên để demo mượn thành công.

### API

`/api/loans/create.php`, chỉ cho thủ thư (khách 401, bạn đọc 403):

| Request | Dùng để |
| --- | --- |
| `GET ?action=readers&q=` | Tìm bạn đọc đang hoạt động theo mã, tên, email; tối đa 20 kết quả |
| `GET ?action=books&q=` | Tìm sách còn trong kho theo tên, ISBN, tác giả; tối đa 20 kết quả |
| `GET ?action=reader&id=` | Đọc lại đúng một bạn đọc và số liệu mượn (dùng khi **Mượn tiếp**); 404 nếu không tồn tại, 422 nếu ID sai hoặc tài khoản không hoạt động |
| `POST ?validate_only=1` | Kiểm tra ở bước xác nhận, không ghi dữ liệu |
| `POST` | Khóa bạn đọc và sách, kiểm tra lại rồi ghi phiếu trong một giao dịch |

Thân request của POST là JSON gồm `user_id`, `book_id`, `return_plan_date`, `description`. Lỗi nghiệp vụ trả 422, dữ liệu đang bị khóa trả 409.

### Kiểm thử

Các lệnh dùng database thử No11 ở trên. Nếu `php` không nằm trong PATH, đặt `$env:PHP_BIN` là đường dẫn tới `php.exe`.

```powershell
$env:DB_NAME='library_no11_test'
php tests/loan_rule.php
node tests/loan_api.mjs
node tests/loan_concurrency.mjs
```

`loan_api.mjs` và `loan_concurrency.mjs` tự chạy PHP ở cổng 8010–8012. Đặt `$env:ROUNDS='30'` để tăng số vòng mượn đồng thời.

Kiểm thử trình duyệt cần PHP (cổng 8000, cùng `DB_NAME`) và Vite đang chạy, Chromium cài như hướng dẫn ở phần T2:

```powershell
$env:DB_NAME='library_no11_test'
node final-frontend/tests/loan.spec.mjs
```

`TEST_ONLY` lọc theo tên kịch bản; `TEST_OUTPUT_DIR` lưu ảnh ba bước và kết quả ra thư mục ngoài repository.

Kiểm thử T2 và No13 (`account.php`, `auth.mjs`, `auth.spec.mjs`, `history.spec.mjs`) phải chạy trên database khác, chỉ nạp sáu file đầu, **không** nạp `fixtures.sql` vì dữ liệu thử No11 làm sai số liệu mong đợi của No13.

### Chạy với PHP 8.6 và Node.js 26 từ thư mục riêng (Windows)

Giải nén bản ZIP chính thức, không cần cài đặt: `php-8.6.1-nts-Win32-vs18-x64.zip` từ [windows.php.net](https://windows.php.net/downloads/releases/) và `node-v26.15.1-win-x64.zip` từ [nodejs.org](https://nodejs.org/dist/v26.15.1/). Đối chiếu SHA256 với giá trị nhà phát hành công bố. PHP 8.6 cần Visual C++ Redistributable bản mới.

Trong thư mục PHP, chép `php.ini-development` thành `php.ini` rồi thêm:

```ini
extension_dir="ext"
extension=mbstring
extension=pdo_mysql
extension=openssl
```

Đổi PATH chỉ cho cửa sổ PowerShell đang mở, sau đó kiểm tra phiên bản:

```powershell
$env:PATH='D:\WebNo4_Tools\node-v26.15.1-win-x64;D:\WebNo4_Tools\php-8.6.1;' + $env:PATH; $env:PHP_BIN='D:\WebNo4_Tools\php-8.6.1\php.exe'; php -v; node -v
```

### Chạy với MySQL 8.4 (Docker)

Tạo tệp **ngoài repository**, ví dụ `D:\WebNo4_Tools\mysql84.env`, có một dòng `MYSQL_ROOT_PASSWORD=` kèm mật khẩu tự đặt. Từ thư mục gốc của repo:

```powershell
docker run -d --name webno4-mysql84 --env-file D:\WebNo4_Tools\mysql84.env -p 127.0.0.1:3307:3306 -v webno4-mysql84-data:/var/lib/mysql -v ${PWD}/database:/webno4/database:ro mysql:8.4
```

Đợi MySQL khởi tạo xong (khoảng một phút ở lần đầu), rồi mở client trong container:

```powershell
docker exec -it -w /webno4 webno4-mysql84 mysql -uroot -p --default-character-set=utf8mb4
```

```sql
CREATE DATABASE library_no11_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE library_no11_test;
```

Nạp bảy file `SOURCE` ở mục "Database thử No11". Trước khi chạy PHP hoặc test, khai báo kết nối:

```powershell
$env:DB_HOST='127.0.0.1'; $env:DB_PORT='3307'; $env:DB_NAME='library_no11_test'; $env:DB_PASS='mật khẩu đã đặt'
```

Dừng và chạy lại container bằng `docker stop webno4-mysql84`, `docker start webno4-mysql84`.

### Phạm vi đã kiểm chứng

| Kiểm thử | PHP 8.6.1 · Node 26.15.1 · MySQL 8.4.13 | PHP 8.0.30 · Node 24.21.0 · MariaDB 10.4.32 |
| --- | --- | --- |
| `loan_rule.php` | 61/61 | 61/61 |
| `loan_api.mjs` | 35/35 | 35/35 |
| `loan_concurrency.mjs` (30 vòng mỗi kịch bản) | 8/8 | 8/8 |
| `loan.spec.mjs` | 41/41 | 41/41 |
| `history.spec.mjs` (No13) | 11/11 | 11/11 |
| `account.php`, `auth.mjs`, `auth.spec.mjs` | đạt | đạt |
| PHP lint, `node --check`, `npm run build` | đạt | đạt |

Giới hạn còn lại:

- Chưa tích hợp với màn hình quản lý bạn đọc (A) và sách (B); chưa kiểm tra số còn lại ở No5.
- Chỉ kiểm thử trên Chromium, chưa kiểm thử giao diện điện thoại.
- Container MySQL chạy giờ UTC: ngày mượn và hạn trả vẫn theo giờ Việt Nam, còn cột `created`, `updated` theo giờ database.
