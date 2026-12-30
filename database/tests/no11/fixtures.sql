-- Dữ liệu thử No11. CHỈ nạp vào database thử (tên kết thúc bằng _test).
-- Yêu cầu đã chạy: auth.sql, catalog.sql, loans.sql. Có thể nạp cùng các seed T2.
-- Ngày tính theo CURRENT_DATE; chạy lại file này để làm mới ngày (không xóa dữ liệu).
-- Dùng ID từ 14001 trở lên để không đụng seed chung. Tên và email đều là dữ liệu giả.
SET NAMES utf8mb4;
SET time_zone = '+07:00';
-- Cùng mật khẩu demo với database/seed_auth.sql.
SET @demo_hash = '$2y$10$fwyIuepW08dBWXHdklbzRe806JNYDFipufswsQshdHy9T78viRWee';

START TRANSACTION;

-- Hai thủ thư để thử lập phiếu đồng thời bằng hai phiên độc lập.
INSERT INTO admins (id, login_id, password) VALUES
    (14001, 'admin_no11', @demo_hash),
    (14002, 'admin_no11_b', @demo_hash)
ON DUPLICATE KEY UPDATE actived_flag = 1;

-- type 1: Giáo viên, 2: Sinh viên. status 0: chờ kích hoạt, 1: hoạt động, 2: bị khóa.
INSERT INTO users (id, type, user_code, name, email, password, status) VALUES
    (14001, 2, 'N11SV01', 'SV đủ điều kiện', 'n11.01@example.com', @demo_hash, 1),
    (14002, 1, 'N11GV02', 'GV đủ điều kiện', 'n11.02@example.com', @demo_hash, 1),
    (14003, 2, 'N11SV03', 'SV bị khóa', 'n11.03@example.com', @demo_hash, 2),
    (14004, 2, NULL, 'SV chờ kích hoạt', 'n11.04@example.com', @demo_hash, 0),
    (14005, 2, 'N11SV05', 'SV có sách quá hạn', 'n11.05@example.com', @demo_hash, 1),
    (14006, 2, 'N11SV06', 'SV dưới hạn mức', 'n11.06@example.com', @demo_hash, 1),
    (14007, 2, 'N11SV07', 'SV đủ hạn mức', 'n11.07@example.com', @demo_hash, 1),
    (14008, 1, 'N11GV08', 'GV dưới hạn mức', 'n11.08@example.com', @demo_hash, 1),
    (14009, 1, 'N11GV09', 'GV đủ hạn mức', 'n11.09@example.com', @demo_hash, 1),
    (14010, 2, 'N11SV10', 'SV đang mượn đầu sách 14001', 'n11.10@example.com', @demo_hash, 1)
ON DUPLICATE KEY UPDATE type = VALUES(type), status = VALUES(status);

INSERT INTO categories (id, code, name, sort_order) VALUES (14001, 'N11TEST', 'Thể loại thử No11', 999)
ON DUPLICATE KEY UPDATE sort_order = VALUES(sort_order);

INSERT INTO books (id, category_id, name, author, shelf, quantity) VALUES
    (14001, 14001, 'Sách thử còn nhiều cuốn', 'Tác giả thử', 'T1-01', 10),
    (14002, 14001, 'Sách thử còn đúng một cuốn', 'Tác giả thử', 'T1-02', 2),
    (14003, 14001, 'Sách thử đã hết', 'Tác giả thử', 'T1-03', 1),
    (14004, 14001, 'Sách thử đã trả đủ', 'Tác giả thử', 'T1-04', 1),
    (14011, 14001, 'Sách thử hạn mức 01', 'Tác giả thử', 'T2-01', 10),
    (14012, 14001, 'Sách thử hạn mức 02', 'Tác giả thử', 'T2-02', 10),
    (14013, 14001, 'Sách thử hạn mức 03', 'Tác giả thử', 'T2-03', 10),
    (14014, 14001, 'Sách thử hạn mức 04', 'Tác giả thử', 'T2-04', 10),
    (14015, 14001, 'Sách thử hạn mức 05', 'Tác giả thử', 'T2-05', 10),
    (14016, 14001, 'Sách thử hạn mức 06', 'Tác giả thử', 'T2-06', 10),
    (14017, 14001, 'Sách thử hạn mức 07', 'Tác giả thử', 'T2-07', 10),
    (14018, 14001, 'Sách thử hạn mức 08', 'Tác giả thử', 'T2-08', 10),
    (14019, 14001, 'Sách thử hạn mức 09', 'Tác giả thử', 'T2-09', 10),
    (14020, 14001, 'Sách thử hạn mức 10', 'Tác giả thử', 'T2-10', 10)
ON DUPLICATE KEY UPDATE quantity = VALUES(quantity);

-- Phiếu chưa trả: hai phiếu quá hạn của 14005, một phiếu đến hạn đúng hôm nay (chưa quá hạn)
-- của 14006 và một phiếu trùng đầu sách của 14010. Phiếu đã trả: 14000005, 14000006.
INSERT INTO book_transactions
    (id, book_id, user_id, borrowed_date, return_plan_date, return_actual_date, lend_admin_id, return_admin_id)
VALUES
    (14000001, 14002, 14005, CURRENT_DATE - INTERVAL 20 DAY, CURRENT_DATE - INTERVAL 6 DAY, NULL, 14001, NULL),
    (14000002, 14003, 14005, CURRENT_DATE - INTERVAL 15 DAY, CURRENT_DATE - INTERVAL 1 DAY, NULL, 14001, NULL),
    (14000003, 14020, 14006, CURRENT_DATE - INTERVAL 14 DAY, CURRENT_DATE, NULL, 14001, NULL),
    (14000004, 14001, 14010, CURRENT_DATE - INTERVAL 1 DAY, CURRENT_DATE + INTERVAL 13 DAY, NULL, 14001, NULL),
    (14000005, 14004, 14001, CURRENT_DATE - INTERVAL 30 DAY, CURRENT_DATE - INTERVAL 16 DAY, CURRENT_DATE - INTERVAL 18 DAY, 14001, 14001),
    (14000006, 14001, 14001, CURRENT_DATE - INTERVAL 40 DAY, CURRENT_DATE - INTERVAL 26 DAY, CURRENT_DATE - INTERVAL 20 DAY, 14001, 14001)
ON DUPLICATE KEY UPDATE
    borrowed_date = VALUES(borrowed_date),
    return_plan_date = VALUES(return_plan_date),
    return_actual_date = VALUES(return_actual_date);

-- Phiếu còn hạn để đạt số đang mượn: 14006 = 4 (thêm 1 phiếu đến hạn hôm nay ở trên),
-- 14007 = 5, 14008 = 9, 14009 = 10. ID = mã bạn đọc * 1000 + thứ tự sách.
INSERT INTO book_transactions (id, book_id, user_id, borrowed_date, return_plan_date, lend_admin_id)
SELECT u.id * 1000 + (b.id - 14010), b.id, u.id,
       CURRENT_DATE - INTERVAL 1 DAY, CURRENT_DATE + INTERVAL 7 DAY, 14001
FROM users AS u
JOIN books AS b ON b.id BETWEEN 14011 AND 14020
WHERE (u.id = 14006 AND b.id <= 14013)
   OR (u.id = 14007 AND b.id <= 14015)
   OR (u.id = 14008 AND b.id <= 14019)
   OR (u.id = 14009 AND b.id <= 14020)
ON DUPLICATE KEY UPDATE
    borrowed_date = VALUES(borrowed_date),
    return_plan_date = VALUES(return_plan_date);

COMMIT;
