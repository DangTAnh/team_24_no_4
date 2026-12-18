SET NAMES utf8mb4;

-- Chỉ dùng cho demo trên DB mới. Mật khẩu chung: Library24!
SET @demo_hash = '$2y$10$fwyIuepW08dBWXHdklbzRe806JNYDFipufswsQshdHy9T78viRWee';

INSERT INTO admins (id, login_id, password) VALUES (1, 'admin001', @demo_hash);

INSERT INTO users (id, type, user_code, name, email, password, status) VALUES
    (13001, 2, 'SVNO1301', 'Nguyễn Minh An', 'an@example.com', @demo_hash, 1),
    (13002, 1, 'GVNO1302', 'Trần Thu Hà', 'ha@example.com', @demo_hash, 1),
    (13003, 2, 'SVNO1303', 'Lê Hoàng Nam', 'nam@example.com', @demo_hash, 1),
    (13004, 2, 'SV004', 'Bạn đọc bị khóa', 'locked@example.com', @demo_hash, 2),
    (13005, 2, NULL, 'Bạn đọc chờ kích hoạt', 'pending@example.com', @demo_hash, 0);
