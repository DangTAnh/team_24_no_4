<?php
declare(strict_types=1);

/*
 * Quy định mượn dùng chung cho Mượn sách (No11), Sổ cái (No12) và Sách của tôi (No18).
 *
 * "Chưa trả" = return_actual_date IS NULL, gồm cả phiếu quá hạn. Số này dùng cho
 * hạn mức và tồn kho. Khác với cột "Đang mượn" của No13 (không tính phiếu quá hạn).
 *
 * Khi lưu phiếu mượn:
 *   loan_begin($db);
 *   $check = loan_check_borrow($db, $userId, $bookId, $dueDate, true);
 *   // $check['allowed'] === false thì rollBack(), ngược lại INSERT rồi commit().
 */

const LOAN_TIMEZONE = 'Asia/Ho_Chi_Minh';
const LOAN_READER_TYPES = [1 => 'Giáo viên', 2 => 'Sinh viên'];

/** Ngày hiện tại theo server, không phụ thuộc cấu hình múi giờ của PHP. */
function loan_today(): string
{
    return (new DateTimeImmutable('now', new DateTimeZone(LOAN_TIMEZONE)))->format('Y-m-d');
}

function loan_add_days(string $date, int $days): string
{
    return (new DateTimeImmutable($date, new DateTimeZone('UTC')))
        ->modify("+{$days} days")
        ->format('Y-m-d');
}

/** Chỉ nhận đúng dạng YYYY-MM-DD và là ngày có thật. */
function loan_is_date(string $value): bool
{
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/D', $value)) {
        return false;
    }
    $date = DateTimeImmutable::createFromFormat('!Y-m-d', $value, new DateTimeZone('UTC'));
    return $date !== false && $date->format('Y-m-d') === $value;
}

/**
 * Trả về quy định đã ép kiểu, hoặc null nếu có giá trị ngoài khoảng hợp lệ
 * (giới hạn trên theo độ rộng cột trong đặc tả).
 */
function loan_parse_rule(array $row): ?array
{
    $limits = [
        'max_books' => [1, 99],
        'loan_days' => [1, 999],
        'renew_days' => [0, 999],
        'max_renew' => [0, 9],
    ];
    $rule = [];
    foreach ($limits as $field => [$min, $max]) {
        $value = filter_var(
            $row[$field] ?? null,
            FILTER_VALIDATE_INT,
            ['options' => ['min_range' => $min, 'max_range' => $max]]
        );
        if ($value === false) {
            return null;
        }
        $rule[$field] = $value;
    }
    return $rule;
}

/** null khi loại bạn đọc chưa có quy định hoặc quy định không hợp lệ. */
function loan_rule_for_type(PDO $db, int $userType): ?array
{
    $statement = $db->prepare(
        'SELECT max_books, loan_days, renew_days, max_renew FROM loan_rules WHERE user_type = ?'
    );
    $statement->execute([$userType]);
    $row = $statement->fetch(PDO::FETCH_ASSOC);
    return $row === false ? null : loan_parse_rule($row);
}

function loan_reader(PDO $db, int $userId, bool $lock = false): ?array
{
    $statement = $db->prepare(
        'SELECT id, type, user_code, name, status FROM users WHERE id = ?' . ($lock ? ' FOR UPDATE' : '')
    );
    $statement->execute([$userId]);
    $row = $statement->fetch(PDO::FETCH_ASSOC);
    if ($row === false) {
        return null;
    }
    foreach (['id', 'type', 'status'] as $field) {
        $row[$field] = (int) $row[$field];
    }
    return $row;
}

function loan_book(PDO $db, int $bookId, bool $lock = false): ?array
{
    $statement = $db->prepare(
        'SELECT id, name, author, isbn, shelf, quantity FROM books WHERE id = ?' . ($lock ? ' FOR UPDATE' : '')
    );
    $statement->execute([$bookId]);
    $row = $statement->fetch(PDO::FETCH_ASSOC);
    if ($row === false) {
        return null;
    }
    $row['id'] = (int) $row['id'];
    $row['quantity'] = (int) $row['quantity'];
    return $row;
}

/** Số phiếu chưa trả và số phiếu quá hạn (hạn trả trước hôm nay) của một bạn đọc. */
function loan_reader_counts(PDO $db, int $userId, string $today): array
{
    $statement = $db->prepare(
        'SELECT COUNT(*) AS open_count,'
        . ' COALESCE(SUM(CASE WHEN return_plan_date < ? THEN 1 ELSE 0 END), 0) AS overdue_count'
        . ' FROM book_transactions WHERE user_id = ? AND return_actual_date IS NULL'
    );
    $statement->execute([$today, $userId]);
    $row = $statement->fetch(PDO::FETCH_ASSOC);
    return ['open_count' => (int) $row['open_count'], 'overdue_count' => (int) $row['overdue_count']];
}

/** Số cuốn của một đầu sách đang ở ngoài thư viện (mọi phiếu chưa trả). */
function loan_book_open_count(PDO $db, int $bookId): int
{
    $statement = $db->prepare(
        'SELECT COUNT(*) FROM book_transactions WHERE book_id = ? AND return_actual_date IS NULL'
    );
    $statement->execute([$bookId]);
    return (int) $statement->fetchColumn();
}

function loan_reader_has_book(PDO $db, int $userId, int $bookId): bool
{
    $statement = $db->prepare(
        'SELECT 1 FROM book_transactions'
        . ' WHERE user_id = ? AND book_id = ? AND return_actual_date IS NULL LIMIT 1'
    );
    $statement->execute([$userId, $bookId]);
    return $statement->fetchColumn() !== false;
}

/**
 * Bổ sung cho bản ghi bạn đọc: tên loại, quy định, số đang mượn, số quá hạn
 * và hạn trả mặc định.
 */
function loan_reader_summary(PDO $db, array $reader, string $today): array
{
    $rule = loan_rule_for_type($db, $reader['type']);
    return $reader + loan_reader_counts($db, $reader['id'], $today) + [
        'type_label' => LOAN_READER_TYPES[$reader['type']] ?? 'Bạn đọc',
        'rule' => $rule,
        'default_due_date' => $rule === null ? null : loan_add_days($today, $rule['loan_days']),
    ];
}

/** Thông báo lỗi của hạn trả, hoặc null nếu hợp lệ. */
function loan_due_date_error(?string $dueDate, string $borrowedDate, int $loanDays, string $typeLabel): ?string
{
    if ($dueDate === null || $dueDate === '') {
        return 'Hãy chọn hạn trả.';
    }
    if (!loan_is_date($dueDate)) {
        return 'Hạn trả không hợp lệ.';
    }
    if ($dueDate <= $borrowedDate) {
        return 'Hạn trả phải sau ngày mượn.';
    }
    if ($dueDate > loan_add_days($borrowedDate, $loanDays)) {
        return "{$typeLabel} được mượn tối đa {$loanDays} ngày.";
    }
    return null;
}

/** Bắt đầu giao dịch lập phiếu mượn. */
function loan_begin(PDO $db): void
{
    // Mức mặc định REPEATABLE READ giữ snapshot từ câu SELECT đầu tiên, có thể đếm thiếu
    // phiếu vừa được người khác lưu. READ COMMITTED luôn đọc dữ liệu đã commit mới nhất.
    // Lệnh này chỉ áp dụng cho giao dịch kế tiếp.
    $db->exec('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
    $db->beginTransaction();
}

/**
 * Kiểm tra toàn bộ điều kiện mượn. Ngày mượn luôn do server quyết định.
 *
 * $lock = false: dùng ở bước xác nhận, chỉ đọc.
 * $lock = true: dùng khi lưu, sau loan_begin(). Khóa bạn đọc rồi đến sách trước khi đếm.
 *
 * Trả về allowed, violations (code, field, message), borrowed_date, reader, book.
 */
function loan_check_borrow(PDO $db, int $userId, int $bookId, ?string $dueDate, bool $lock = false): array
{
    if ($lock && !$db->inTransaction()) {
        throw new LogicException('loan_check_borrow() cần một giao dịch khi khóa bản ghi.');
    }

    // Thứ tự khóa cố định (bạn đọc, rồi sách) để hai giao dịch không khóa chéo nhau.
    $reader = loan_reader($db, $userId, $lock);
    $book = loan_book($db, $bookId, $lock);
    $today = loan_today();

    $violations = [];
    $add = static function (string $code, string $field, string $message) use (&$violations): void {
        $violations[] = ['code' => $code, 'field' => $field, 'message' => $message];
    };

    if ($reader === null || $reader['status'] !== 1) {
        $add('reader_inactive', 'user_id', 'Tài khoản bạn đọc không hoạt động.');
    }
    if ($reader !== null) {
        $reader = loan_reader_summary($db, $reader, $today);
        if ($reader['rule'] === null) {
            $add('rule_invalid', 'user_id', 'Chưa có quy định mượn hợp lệ cho loại bạn đọc này.');
        }
        if ($reader['overdue_count'] > 0) {
            $add('overdue', 'user_id', "Bạn đọc đang có {$reader['overdue_count']} sách quá hạn, cần trả trước khi mượn thêm.");
        }
        if ($reader['rule'] !== null && $reader['open_count'] >= $reader['rule']['max_books']) {
            $add('limit_reached', 'user_id', "Bạn đọc đã mượn đủ {$reader['rule']['max_books']} cuốn.");
        }
    }

    if ($book === null) {
        $add('book_missing', 'book_id', 'Hãy chọn sách.');
    } else {
        $book['open_count'] = loan_book_open_count($db, $bookId);
        $book['available'] = max(0, $book['quantity'] - $book['open_count']);
        if ($reader !== null && loan_reader_has_book($db, $userId, $bookId)) {
            $add('already_borrowed', 'book_id', 'Bạn đọc đang mượn sách này.');
        }
        if ($book['available'] < 1) {
            $add('out_of_stock', 'book_id', 'Sách đã được mượn hết.');
        }
    }

    if ($reader !== null && $reader['rule'] !== null) {
        $dueError = loan_due_date_error($dueDate, $today, $reader['rule']['loan_days'], $reader['type_label']);
        if ($dueError !== null) {
            $add('due_date', 'return_plan_date', $dueError);
        }
    }

    return [
        'allowed' => $violations === [],
        'violations' => $violations,
        'borrowed_date' => $today,
        'reader' => $reader,
        'book' => $book,
    ];
}
