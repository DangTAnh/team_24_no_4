SET NAMES utf8mb4;

-- Dữ liệu mẫu cho categories (15 thể loại để kiểm thử tìm kiếm và phân trang)
-- và books (12 đầu sách với ID 1..12 để phần Mượn/Trả (C) tham chiếu làm lịch sử mượn).

INSERT INTO categories (id, code, name, sort_order) VALUES
    (1, 'IT01', 'Công nghệ thông tin', 10),
    (2, 'STEM01', 'Khoa học tự nhiên', 20),
    (3, 'MATH01', 'Toán học ứng dụng', 30),
    (4, 'ECON01', 'Kinh tế học', 40),
    (5, 'MGMT01', 'Quản trị kinh doanh', 50),
    (6, 'LANG01', 'Ngoại ngữ', 60),
    (7, 'LIT01', 'Văn học Việt Nam', 70),
    (8, 'LIT02', 'Văn học nước ngoài', 80),
    (9, 'HIST01', 'Lịch sử', 90),
    (10, 'LAW01', 'Pháp luật đại cương', 100),
    (11, 'PSY01', 'Tâm lý học', 110),
    (12, 'DES01', 'Thiết kế đồ họa', 120),
    (13, 'ELEC01', 'Kỹ thuật điện tử', 130),
    (14, 'ARCH01', 'Kiến trúc xây dựng', 140),
    (15, 'SKILL01', 'Kỹ năng mềm', 150)
ON DUPLICATE KEY UPDATE
    name = VALUES(name),
    sort_order = VALUES(sort_order);

INSERT INTO books (id, category_id, isbn, name, author, publisher, publish_year, shelf, quantity, description) VALUES
    (1, 1, '9786043236501', 'Lập trình PHP và MySQL thực chiến', 'Nguyễn Văn An', 'NXB Khoa học và Kỹ thuật', 2024, 'A1-01', 5, 'Giáo trình xây dựng API PHP thuần kết nối MySQL bằng PDO.'),
    (2, 1, '9786043157202', 'Cơ sở dữ liệu quan hệ MySQL', 'Trần Thị Bình', 'NXB Thông tin và Truyền thông', 2023, 'A1-02', 4, 'Thiết kế lược đồ chuẩn hóa và tối ưu truy vấn MySQL.'),
    (3, 3, '9786047342107', 'Toán rời rạc ứng dụng trong Tin học', 'Lê Minh Cường', 'NXB Đại học Quốc gia', 2022, 'B2-01', 6, 'Logic mệnh đề, đồ thị và tổ hợp dành cho sinh viên CNTT.'),
    (4, 1, '9786043236599', 'Phát triển giao diện hiện đại với Vue 3', 'Phạm Đức Dũng', 'NXB Thanh Niên', 2025, 'A1-03', 3, 'Composition API, Vue Router và tối ưu trạng thái ứng dụng.'),
    (5, 2, '9786040312456', 'Vật lý đại cương Tập 1', 'Lương Duyên Bình', 'NXB Giáo dục', 2021, 'B1-04', 8, 'Cơ học và nhiệt học cho khối ngành kỹ thuật.'),
    (6, 4, '9786049821103', 'Nguyên lý kinh tế học vĩ mô', 'N. Gregory Mankiw', 'NXB Hồng Đức', 2022, 'C1-01', 5, 'Tài liệu nền tảng về chính sách tài khóa và tiền tệ.'),
    (7, 5, '9786048019224', 'Quản trị dự án phần mềm', 'Đỗ Quang Huy', 'NXB Bách Khoa', 2024, 'C2-02', 4, 'Quy trình Agile/Scrum, ước lượng và quản lý rủi ro.'),
    (8, 6, '9786040298112', 'Ngữ pháp tiếng Anh học thuật', 'Raymond Murphy', 'NXB Tổng hợp TP.HCM', 2023, 'D1-01', 7, 'Hệ thống ngữ pháp và bài tập thực hành nâng cao.'),
    (9, 7, '9786041189021', 'Số đỏ', 'Vũ Trọng Phụng', 'NXB Văn học', 2020, 'E1-05', 4, 'Tác phẩm văn học hiện thực phê phán kinh điển.'),
    (10, 11, '9786043456712', 'Tư duy nhanh và chậm', 'Daniel Kahneman', 'NXB Thế giới', 2023, 'F1-02', 3, 'Hai hệ thống tư duy và các thiên kiến nhận thức.'),
    (11, 13, '9786049123405', 'Kỹ thuật mạch điện tử cơ bản', 'Hoàng Văn Minh', 'NXB Khoa học và Kỹ thuật', 2022, 'G1-03', 5, 'Linh kiện bán dẫn, khuếch đại và mạch số.'),
    (12, 15, '9786045678901', 'Kỹ năng giao tiếp và làm việc nhóm', 'Trần Ngọc Lan', 'NXB Lao động', 2024, 'H1-01', 6, 'Phương pháp giao tiếp hiệu quả trong môi trường dự án.')
ON DUPLICATE KEY UPDATE
    category_id = VALUES(category_id),
    name = VALUES(name),
    author = VALUES(author),
    shelf = VALUES(shelf),
    quantity = VALUES(quantity);
