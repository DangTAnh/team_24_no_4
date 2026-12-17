-- Chỉ dùng cho database thử local. Chạy một lần sau database/loans.sql.
USE library_c_test;

-- Giữ nguyên các bảng và các hàng đã có. Các ID mẫu dùng khoảng 13001–13011.
CREATE TABLE IF NOT EXISTS categories (
    id INT NOT NULL PRIMARY KEY,
    code VARCHAR(10) NOT NULL,
    name VARCHAR(50) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

ALTER TABLE books
    ADD COLUMN IF NOT EXISTS category_id INT NULL,
    ADD COLUMN IF NOT EXISTS name VARCHAR(250) NULL,
    ADD COLUMN IF NOT EXISTS isbn VARCHAR(13) NULL;
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS user_code VARCHAR(15) NULL,
    ADD COLUMN IF NOT EXISTS name VARCHAR(250) NULL,
    ADD COLUMN IF NOT EXISTS type INT NULL;

SET @demo_day = CURRENT_DATE;
SET @window_start = DATE_SUB(@demo_day, INTERVAL 12 MONTH);
SET @old_day = DATE_SUB(@demo_day, INTERVAL 13 MONTH);

START TRANSACTION;

INSERT INTO categories (id, code, name) VALUES
    (13001, 'NO13IT', 'Công nghệ'),
    (13002, 'NO13STEM', 'Khoa học');

INSERT INTO books (id, category_id, name, isbn) VALUES
    (13001, 13001, 'Lập trình PHP', '9786043236501'),
    (13002, 13001, 'Cơ sở dữ liệu MySQL', '9786043157202'),
    (13003, 13002, 'Toán rời rạc', '9786047342107');

INSERT INTO users (id, user_code, name, type) VALUES
    (13001, 'SVNO1301', 'Nguyễn Minh An', 2),
    (13002, 'GVNO1302', 'Trần Thu Hà', 1),
    (13003, 'SVNO1303', 'Lê Hoàng Nam', 2);

INSERT INTO book_transactions (
    id, book_id, user_id, borrowed_date, return_plan_date, return_actual_date,
    renew_count, lend_admin_id, return_admin_id, description
) VALUES
    (13001, 13001, 13001, @demo_day - INTERVAL 10 DAY, @demo_day + INTERVAL 4 DAY, NULL, 0, 1, NULL, 'No13: Chua den han'),
    (13002, 13002, 13001, @demo_day - INTERVAL 16 DAY, @demo_day - INTERVAL 2 DAY, NULL, 0, 1, NULL, 'No13: Qua han 2 ngay'),
    (13003, 13003, 13002, @demo_day - INTERVAL 35 DAY, @demo_day - INTERVAL 5 DAY, NULL, 0, 1, NULL, 'No13: Qua han 5 ngay'),
    (13004, 13001, 13002, @demo_day - INTERVAL 40 DAY, @demo_day - INTERVAL 10 DAY, NULL, 0, 1, NULL, 'No13: Qua han 10 ngay'),
    (13005, 13002, 13003, @demo_day - INTERVAL 34 DAY, @demo_day - INTERVAL 20 DAY, NULL, 0, 1, NULL, 'No13: Qua han 20 ngay'),
    (13006, 13003, 13003, @demo_day - INTERVAL 38 DAY, @demo_day - INTERVAL 17 DAY, @demo_day - INTERVAL 20 DAY, 1, 1, 1, 'No13: Gia han va tra dung han'),
    (13007, 13001, 13001, @demo_day - INTERVAL 45 DAY, @demo_day - INTERVAL 31 DAY, @demo_day - INTERVAL 31 DAY, 0, 1, 1, 'No13: Tra ngay den han'),
    (13008, 13001, 13002, @demo_day - INTERVAL 80 DAY, @demo_day - INTERVAL 50 DAY, @demo_day - INTERVAL 46 DAY, 0, 1, 1, 'No13: Tra muon 4 ngay'),
    (13009, 13002, 13002, @window_start, @window_start + INTERVAL 30 DAY, @window_start + INTERVAL 12 DAY, 0, 1, 1, 'No13: Dung moc 12 thang'),
    (13010, 13003, 13001, @old_day, @old_day + INTERVAL 14 DAY, @old_day + INTERVAL 8 DAY, 0, 1, 1, 'No13: Ngoai moc 12 thang'),
    (13011, 13002, 13001, @demo_day - INTERVAL 60 DAY, @demo_day - INTERVAL 46 DAY, @demo_day - INTERVAL 48 DAY, 0, 1, 1, 'No13: Tra som');

COMMIT;
