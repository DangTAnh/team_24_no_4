-- Biến đầu vào theo phiên. Đặt NULL để dùng mặc định.
SET @no13_today = COALESCE(@no13_today, CURRENT_DATE);
SET @no13_from = COALESCE(@no13_from, DATE_SUB(@no13_today, INTERVAL 12 MONTH));
SET @no13_to = COALESCE(@no13_to, @no13_today);
SET @no13_book = TRIM(COALESCE(@no13_book, ''));
SET @no13_reader = TRIM(COALESCE(@no13_reader, ''));
SET @no13_book_like = CONCAT('%', REPLACE(REPLACE(REPLACE(@no13_book, '!', '!!'), '%', '!%'), '_', '!_'), '%');
SET @no13_reader_like = CONCAT('%', REPLACE(REPLACE(REPLACE(@no13_reader, '!', '!!'), '%', '!%'), '_', '!_'), '%');

-- Đang mượn theo diễn giải đã duyệt: chưa trả và chưa quá hạn.
SELECT b.id AS book_id, b.name AS book_name, c.name AS category_name,
    COUNT(*) AS loan_count,
    SUM(CASE WHEN t.return_actual_date IS NULL AND t.return_plan_date >= @no13_today THEN 1 ELSE 0 END) AS borrowing_count,
    SUM(CASE WHEN t.return_actual_date > t.return_plan_date THEN 1 ELSE 0 END) AS late_return_count,
    MAX(t.borrowed_date) AS latest_borrowed_date
FROM book_transactions AS t
JOIN books AS b ON b.id = t.book_id
JOIN users AS u ON u.id = t.user_id
LEFT JOIN categories AS c ON c.id = b.category_id
WHERE t.borrowed_date BETWEEN @no13_from AND @no13_to
  AND (@no13_book = '' OR b.name LIKE @no13_book_like ESCAPE '!' OR b.isbn LIKE @no13_book_like ESCAPE '!')
  AND (@no13_reader = '' OR u.user_code LIKE @no13_reader_like ESCAPE '!' OR u.name LIKE @no13_reader_like ESCAPE '!')
GROUP BY b.id, b.name, c.name
ORDER BY loan_count DESC, b.id ASC;

SELECT u.id AS user_id, u.user_code, u.name AS reader_name, u.type AS reader_type,
    COUNT(*) AS loan_count,
    SUM(CASE WHEN t.return_actual_date IS NULL AND t.return_plan_date >= @no13_today THEN 1 ELSE 0 END) AS borrowing_count,
    SUM(CASE WHEN t.return_actual_date > t.return_plan_date THEN 1 ELSE 0 END) AS late_return_count,
    MAX(t.borrowed_date) AS latest_borrowed_date
FROM book_transactions AS t
JOIN books AS b ON b.id = t.book_id
JOIN users AS u ON u.id = t.user_id
LEFT JOIN categories AS c ON c.id = b.category_id
WHERE t.borrowed_date BETWEEN @no13_from AND @no13_to
  AND (@no13_book = '' OR b.name LIKE @no13_book_like ESCAPE '!' OR b.isbn LIKE @no13_book_like ESCAPE '!')
  AND (@no13_reader = '' OR u.user_code LIKE @no13_reader_like ESCAPE '!' OR u.name LIKE @no13_reader_like ESCAPE '!')
GROUP BY u.id, u.user_code, u.name, u.type
ORDER BY loan_count DESC, u.id ASC;

-- Chi tiết: đặt đúng một @no13_book_id hoặc @no13_user_id. Cả hai NULL trả 0 dòng.
SELECT t.id, b.id AS book_id, b.name AS book_name, b.isbn, c.name AS category_name,
    u.id AS user_id, u.user_code, u.name AS reader_name, u.type AS reader_type,
    t.borrowed_date, t.return_plan_date, t.return_actual_date, t.renew_count,
    GREATEST(DATEDIFF(COALESCE(t.return_actual_date, @no13_today), t.return_plan_date), 0) AS late_days,
    CASE WHEN t.return_actual_date > t.return_plan_date THEN 'returned_late'
         WHEN t.return_actual_date IS NOT NULL THEN 'returned'
         WHEN t.return_plan_date < @no13_today THEN 'overdue'
         ELSE 'borrowing' END AS status
FROM book_transactions AS t
JOIN books AS b ON b.id = t.book_id
JOIN users AS u ON u.id = t.user_id
LEFT JOIN categories AS c ON c.id = b.category_id
WHERE t.borrowed_date BETWEEN @no13_from AND @no13_to
  AND (@no13_book = '' OR b.name LIKE @no13_book_like ESCAPE '!' OR b.isbn LIKE @no13_book_like ESCAPE '!')
  AND (@no13_reader = '' OR u.user_code LIKE @no13_reader_like ESCAPE '!' OR u.name LIKE @no13_reader_like ESCAPE '!')
  AND ((@no13_book_id IS NOT NULL AND @no13_user_id IS NULL AND t.book_id = @no13_book_id)
    OR (@no13_user_id IS NOT NULL AND @no13_book_id IS NULL AND t.user_id = @no13_user_id))
ORDER BY t.borrowed_date DESC, t.id DESC;
