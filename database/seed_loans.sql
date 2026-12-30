-- Dữ liệu demo tích hợp: chỉ thêm phiếu, chạy một lần trên DB mới.
-- Chạy auth.sql, catalog.sql, seed_auth.sql, seed_catalog.sql, loans.sql trước.
-- ISBN 9786043236501/9786043157202/9786047342107 tương ứng books.id 1/2/3.
-- Dùng users.id 13001–13003 và admins.id 1 có sẵn; không tạo/sửa bảng A/B.
-- Ngày tính theo giờ Việt Nam, giống server ứng dụng, kể cả khi database chạy giờ UTC.
SET time_zone = '+07:00';
SET @demo_day = CURRENT_DATE;
SET @window_start = DATE_SUB(@demo_day, INTERVAL 12 MONTH);
SET @old_day = DATE_SUB(@demo_day, INTERVAL 13 MONTH);
START TRANSACTION;
INSERT INTO book_transactions (
    id, book_id, user_id, borrowed_date, return_plan_date, return_actual_date,
    renew_count, lend_admin_id, return_admin_id, description
) VALUES
    (13001, 1, 13001, @demo_day - INTERVAL 10 DAY, @demo_day + INTERVAL 4 DAY, NULL, 0, 1, NULL, 'No13: Chua den han'),
    (13002, 2, 13001, @demo_day - INTERVAL 16 DAY, @demo_day - INTERVAL 2 DAY, NULL, 0, 1, NULL, 'No13: Qua han 2 ngay'),
    (13003, 3, 13002, @demo_day - INTERVAL 35 DAY, @demo_day - INTERVAL 5 DAY, NULL, 0, 1, NULL, 'No13: Qua han 5 ngay'),
    (13004, 1, 13002, @demo_day - INTERVAL 40 DAY, @demo_day - INTERVAL 10 DAY, NULL, 0, 1, NULL, 'No13: Qua han 10 ngay'),
    (13005, 2, 13003, @demo_day - INTERVAL 34 DAY, @demo_day - INTERVAL 20 DAY, NULL, 0, 1, NULL, 'No13: Qua han 20 ngay'),
    (13006, 3, 13003, @demo_day - INTERVAL 38 DAY, @demo_day - INTERVAL 17 DAY, @demo_day - INTERVAL 20 DAY, 1, 1, 1, 'No13: Gia han va tra dung han'),
    (13007, 1, 13001, @demo_day - INTERVAL 45 DAY, @demo_day - INTERVAL 31 DAY, @demo_day - INTERVAL 31 DAY, 0, 1, 1, 'No13: Tra ngay den han'),
    (13008, 1, 13002, @demo_day - INTERVAL 80 DAY, @demo_day - INTERVAL 50 DAY, @demo_day - INTERVAL 46 DAY, 0, 1, 1, 'No13: Tra muon 4 ngay'),
    (13009, 2, 13002, @window_start, @window_start + INTERVAL 30 DAY, @window_start + INTERVAL 12 DAY, 0, 1, 1, 'No13: Dung moc 12 thang'),
    (13010, 3, 13001, @old_day, @old_day + INTERVAL 14 DAY, @old_day + INTERVAL 8 DAY, 0, 1, 1, 'No13: Ngoai moc 12 thang'),
    (13011, 2, 13001, @demo_day - INTERVAL 60 DAY, @demo_day - INTERVAL 46 DAY, @demo_day - INTERVAL 48 DAY, 0, 1, 1, 'No13: Tra som');

COMMIT;
