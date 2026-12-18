SET NAMES utf8mb4;

-- Schema cho phân hệ Kho sách và Thể loại (No2–No7) theo đặc tả No4_quan_ly_thu_vien.
-- Khóa chính dùng INT có dấu để tương thích khóa ngoại từ bảng book_transactions (loans.sql).

CREATE TABLE IF NOT EXISTS categories (
    id INT NOT NULL AUTO_INCREMENT,
    code VARCHAR(10) NOT NULL,
    name VARCHAR(50) NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    updated DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_categories_code (code),
    UNIQUE KEY uq_categories_name (name),
    KEY idx_categories_sort_order (sort_order, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS books (
    id INT NOT NULL AUTO_INCREMENT,
    category_id INT NOT NULL,
    isbn VARCHAR(13) NULL DEFAULT NULL,
    name VARCHAR(250) NOT NULL,
    author VARCHAR(250) NOT NULL,
    publisher VARCHAR(100) NULL DEFAULT NULL,
    publish_year INT NULL DEFAULT NULL,
    shelf VARCHAR(20) NULL DEFAULT NULL,
    quantity INT NOT NULL DEFAULT 1,
    cover VARCHAR(250) NULL DEFAULT NULL,
    description TEXT NULL DEFAULT NULL,
    updated DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_books_isbn (isbn),
    KEY idx_books_category_id (category_id),
    KEY idx_books_name (name),
    CONSTRAINT fk_books_category FOREIGN KEY (category_id)
        REFERENCES categories (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
