-- Chạy sau khi đã tạo các bảng admins, users và books của nhóm.
-- Các khóa ngoại dùng INT có dấu, cùng kiểu với cột id theo đặc tả No4.

CREATE TABLE loan_rules (
    id INT NOT NULL AUTO_INCREMENT,
    user_type INT NOT NULL,
    max_books INT NOT NULL,
    loan_days INT NOT NULL,
    renew_days INT NOT NULL,
    max_renew INT NOT NULL,
    updated DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_loan_rules_user_type (user_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 1: Giáo viên, 2: Sinh viên.
INSERT INTO loan_rules (user_type, max_books, loan_days, renew_days, max_renew)
VALUES
    (1, 10, 30, 7, 1),
    (2, 5, 14, 7, 1);

CREATE TABLE book_transactions (
    id INT NOT NULL AUTO_INCREMENT,
    book_id INT NOT NULL,
    user_id INT NOT NULL,
    borrowed_date DATE NOT NULL,
    return_plan_date DATE NOT NULL,
    return_actual_date DATE NULL DEFAULT NULL,
    renew_count INT NOT NULL DEFAULT 0,
    lend_admin_id INT NOT NULL,
    return_admin_id INT NULL DEFAULT NULL,
    description VARCHAR(500) NULL DEFAULT NULL,
    updated DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_book_transactions_book_open (book_id, return_actual_date),
    KEY idx_book_transactions_user_open (user_id, return_actual_date),
    KEY idx_book_transactions_borrowed_date (borrowed_date),
    CONSTRAINT fk_book_transactions_book FOREIGN KEY (book_id)
        REFERENCES books (id) ON DELETE RESTRICT,
    CONSTRAINT fk_book_transactions_user FOREIGN KEY (user_id)
        REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT fk_book_transactions_lend_admin FOREIGN KEY (lend_admin_id)
        REFERENCES admins (id) ON DELETE RESTRICT,
    CONSTRAINT fk_book_transactions_return_admin FOREIGN KEY (return_admin_id)
        REFERENCES admins (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
