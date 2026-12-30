<?php
declare(strict_types=1);

/*
 * Kiểm thử final-api/helpers/loan_rule.php trên database thử.
 * Chuẩn bị: nạp auth.sql, catalog.sql, loans.sql rồi database/tests/no11/fixtures.sql.
 * Chạy: đặt biến môi trường DB_NAME=library_no11_test, rồi: php tests/loan_rule.php
 */

require_once __DIR__ . '/../final-api/app/common/db.php';
require_once __DIR__ . '/../final-api/helpers/loan_rule.php';

// Tiến trình phụ cho kiểm thử đồng thời: chờ khóa rồi in ra các mã bị từ chối.
if (($argv[1] ?? '') === 'child') {
    $db = db();
    loan_begin($db);
    echo "ready\n";
    fflush(STDOUT);
    $result = loan_check_borrow($db, (int) $argv[2], (int) $argv[3], loan_add_days(loan_today(), 1), true);
    $db->rollBack();
    echo json_encode(array_column($result['violations'], 'code'));
    exit;
}

if (!str_ends_with((string) getenv('DB_NAME'), '_test')) {
    fwrite(STDERR, "Dừng: DB_NAME phải là database thử (kết thúc bằng _test).\n");
    exit(2);
}

$passed = 0;
$failed = 0;

function check(bool $condition, string $name): void
{
    global $passed, $failed;
    $condition ? $passed++ : $failed++;
    echo ($condition ? 'PASS' : 'FAIL') . "  {$name}\n";
}

function codes(array $result): array
{
    return array_column($result['violations'], 'code');
}

function borrow(int $userId, int $bookId, ?string $dueDate = null): array
{
    return loan_check_borrow(db(), $userId, $bookId, $dueDate ?? loan_add_days(loan_today(), 1));
}

/** Sửa dữ liệu tạm thời rồi luôn hoàn tác. */
function rolled_back(callable $body): void
{
    db()->beginTransaction();
    try {
        $body(db());
    } finally {
        db()->rollBack();
    }
}

function second_connection(): PDO
{
    $connection = new PDO(
        sprintf(
            'mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4',
            getenv('DB_HOST') ?: '127.0.0.1',
            getenv('DB_PORT') ?: 3306,
            getenv('DB_NAME')
        ),
        getenv('DB_USER') ?: 'root',
        (string) getenv('DB_PASS'),
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]
    );
    $connection->exec('SET SESSION innodb_lock_wait_timeout = 1');
    return $connection;
}

function insert_loan(PDO $db, int $userId, int $bookId): int
{
    $today = loan_today();
    $db->prepare(
        'INSERT INTO book_transactions (book_id, user_id, borrowed_date, return_plan_date, lend_admin_id)'
        . ' VALUES (?, ?, ?, ?, 14001)'
    )->execute([$bookId, $userId, $today, loan_add_days($today, 7)]);
    return (int) $db->lastInsertId();
}

function delete_loan(PDO $db, int $id): void
{
    $db->prepare('DELETE FROM book_transactions WHERE id = ?')->execute([$id]);
}

$due = db()->query('SELECT return_plan_date FROM book_transactions WHERE id = 14000003')->fetchColumn();
if ($due !== loan_today()) {
    fwrite(STDERR, "Dừng: thiếu dữ liệu thử hoặc dữ liệu đã cũ. Nạp lại database/tests/no11/fixtures.sql.\n");
    exit(2);
}
$today = loan_today();

echo "== Quy định theo loại bạn đọc\n";
check(loan_rule_for_type(db(), 2) === ['max_books' => 5, 'loan_days' => 14, 'renew_days' => 7, 'max_renew' => 1], 'Sinh viên: 5 cuốn, 14 ngày, +7, 1 lần');
check(loan_rule_for_type(db(), 1) === ['max_books' => 10, 'loan_days' => 30, 'renew_days' => 7, 'max_renew' => 1], 'Giáo viên: 10 cuốn, 30 ngày, +7, 1 lần');
check(loan_rule_for_type(db(), 99) === null, 'Loại không có quy định trả về null');
rolled_back(function (PDO $db): void {
    $db->exec('UPDATE loan_rules SET max_books = 4, loan_days = 3 WHERE user_type = 2');
    check(codes(borrow(14006, 14001)) === ['limit_reached'], 'Đổi max_books trong DB thì hạn mức đổi theo');
    $result = borrow(14001, 14001, loan_add_days(loan_today(), 4));
    check($result['violations'][0]['message'] === 'Sinh viên được mượn tối đa 3 ngày.', 'Đổi loan_days trong DB thì hạn trả đổi theo');
});
foreach (['max_books = 0', 'loan_days = 0', 'renew_days = -1', 'max_renew = -1', 'loan_days = 1000'] as $change) {
    rolled_back(function (PDO $db) use ($change): void {
        $db->exec("UPDATE loan_rules SET {$change} WHERE user_type = 2");
        check(codes(borrow(14001, 14001)) === ['rule_invalid'], "Quy định không hợp lệ ({$change}) bị từ chối");
    });
}
rolled_back(function (PDO $db): void {
    $db->exec('DELETE FROM loan_rules WHERE user_type = 2');
    check(codes(borrow(14001, 14001)) === ['rule_invalid'], 'Thiếu quy định mượn bị từ chối');
});
rolled_back(function (PDO $db): void {
    $db->exec('UPDATE users SET type = 3 WHERE id = 14001');
    check(codes(borrow(14001, 14001)) === ['rule_invalid'], 'Loại bạn đọc lạ bị từ chối');
});

echo "== Trường hợp được mượn\n";
$result = borrow(14001, 14001);
check($result['allowed'] && $result['violations'] === [], 'Sinh viên đủ điều kiện mượn được');
check($result['borrowed_date'] === $today, 'Ngày mượn là hôm nay theo server');
check($result['reader']['default_due_date'] === loan_add_days($today, 14), 'Hạn trả mặc định sinh viên +14 ngày');
$result = borrow(14002, 14001);
check($result['allowed'] && $result['reader']['default_due_date'] === loan_add_days($today, 30), 'Giáo viên đủ điều kiện, mặc định +30 ngày');

echo "== Tài khoản\n";
check(in_array('reader_inactive', codes(borrow(14003, 14001)), true), 'Tài khoản bị khóa bị từ chối');
check(in_array('reader_inactive', codes(borrow(14004, 14001)), true), 'Tài khoản chưa kích hoạt bị từ chối');
check(codes(borrow(999999, 14001)) === ['reader_inactive'], 'Bạn đọc không tồn tại bị từ chối');
check(codes(borrow(14001, 999999)) === ['book_missing'], 'Sách không tồn tại bị từ chối');

echo "== Quá hạn, hạn mức, trùng đầu sách\n";
$result = borrow(14005, 14001);
check(codes($result) === ['overdue'], 'Có sách quá hạn bị từ chối');
check($result['violations'][0]['message'] === 'Bạn đọc đang có 2 sách quá hạn, cần trả trước khi mượn thêm.', 'Thông báo nêu đúng số phiếu quá hạn');
$result = borrow(14006, 14001);
check($result['allowed'] && $result['reader']['open_count'] === 4, 'Sinh viên đang mượn 4/5 được mượn');
check($result['reader']['overdue_count'] === 0, 'Phiếu đến hạn hôm nay chưa tính quá hạn');
$result = borrow(14007, 14001);
check(codes($result) === ['limit_reached'] && $result['violations'][0]['message'] === 'Bạn đọc đã mượn đủ 5 cuốn.', 'Sinh viên đủ 5 cuốn bị từ chối');
$result = borrow(14008, 14001);
check($result['allowed'] && $result['reader']['open_count'] === 9, 'Giáo viên đang mượn 9/10 được mượn');
check(codes(borrow(14009, 14001)) === ['limit_reached'], 'Giáo viên đủ 10 cuốn bị từ chối');
check(codes(borrow(14010, 14001)) === ['already_borrowed'], 'Đang mượn chính đầu sách đó bị từ chối');
rolled_back(function (PDO $db): void {
    $db->exec('UPDATE book_transactions SET return_actual_date = CURRENT_DATE WHERE id = 14000004');
    check(borrow(14010, 14001)['allowed'], 'Trả rồi thì mượn lại được đầu sách đó');
});

echo "== Tồn kho\n";
$result = borrow(14001, 14001);
check($result['book']['available'] === 9, 'Sách nhiều cuốn: phiếu đã trả không bị trừ');
$result = borrow(14001, 14002);
check($result['allowed'] && $result['book']['available'] === 1, 'Còn đúng một cuốn (phiếu quá hạn chưa trả vẫn bị trừ)');
$result = borrow(14001, 14003);
check(codes($result) === ['out_of_stock'] && $result['book']['available'] === 0, 'Cuốn duy nhất đang quá hạn thì sách hết');
$result = borrow(14001, 14004);
check($result['allowed'] && $result['book']['available'] === 1, 'Phiếu đã trả không tính vào số đang mượn');
check(loan_reader_counts(db(), 14001, $today) === ['open_count' => 0, 'overdue_count' => 0], 'Bạn đọc chỉ có phiếu đã trả: 0 đang mượn');

echo "== Hạn trả\n";
$borrowed = '2026-02-20';
$error = static fn(?string $value): ?string => loan_due_date_error($value, $borrowed, 14, 'Sinh viên');
check($error(null) === 'Hãy chọn hạn trả.' && $error('') === 'Hãy chọn hạn trả.', 'Bỏ trống hạn trả');
check($error('2026-02-20') === 'Hạn trả phải sau ngày mượn.', 'Hạn trả bằng ngày mượn bị từ chối');
check($error('2026-02-19') === 'Hạn trả phải sau ngày mượn.', 'Hạn trả trước ngày mượn bị từ chối');
check($error('2026-02-21') === null, 'Hạn trả sau ngày mượn 1 ngày được nhận');
check($error('2026-03-06') === null, 'Đúng giới hạn 14 ngày (qua cuối tháng 2) được nhận');
check($error('2026-03-07') === 'Sinh viên được mượn tối đa 14 ngày.', 'Vượt giới hạn 1 ngày bị từ chối');
foreach (['2026-02-30', '2026-2-21', '21/02/2026', 'abc', "2026-02-21\n", "2026-02-21\0"] as $invalid) {
    check($error($invalid) === 'Hạn trả không hợp lệ.', 'Ngày sai bị từ chối: ' . json_encode($invalid));
}
check(borrow(14002, 14001, loan_add_days($today, 30))['allowed'], 'Giáo viên đúng 30 ngày được nhận');
check(codes(borrow(14002, 14001, loan_add_days($today, 31))) === ['due_date'], 'Giáo viên 31 ngày bị từ chối');
check(codes(borrow(14001, 14001, $today)) === ['due_date'], 'Hạn trả hôm nay bị từ chối khi kiểm tra đầy đủ');

echo "== Múi giờ\n";
$previous = date_default_timezone_get();
date_default_timezone_set('Pacific/Pago_Pago');
check(loan_today() === gmdate('Y-m-d', time() + 7 * 3600), 'Ngày hôm nay theo giờ Việt Nam dù PHP đặt múi giờ khác');
date_default_timezone_set($previous);

echo "== Giao dịch và khóa\n";
try {
    loan_check_borrow(db(), 14001, 14001, loan_add_days($today, 1), true);
    check(false, 'Khóa khi chưa mở giao dịch phải báo lỗi');
} catch (LogicException $exception) {
    check(true, 'Khóa khi chưa mở giao dịch phải báo lỗi');
}

$other = second_connection();
$blocked = static function (string $sql) use ($other): bool {
    $other->beginTransaction();
    try {
        $other->query($sql)->fetchAll();
        return false;
    } catch (PDOException $exception) {
        if (($exception->errorInfo[1] ?? null) !== 1205) {
            throw $exception;
        }
        return true;
    } finally {
        $other->rollBack();
    }
};
$lockReader = 'SELECT id FROM users WHERE id = 14001 FOR UPDATE';
$lockBook = 'SELECT id FROM books WHERE id = 14001 FOR UPDATE';

loan_begin(db());
loan_check_borrow(db(), 14001, 14001, loan_add_days($today, 1), false);
check(!$blocked($lockReader) && !$blocked($lockBook), 'Bước xác nhận (lock = false) không khóa');
loan_check_borrow(db(), 14001, 14001, loan_add_days($today, 1), true);
check($blocked($lockReader), 'Khi lưu, bản ghi bạn đọc bị khóa');
check($blocked($lockBook), 'Khi lưu, bản ghi sách bị khóa');
db()->rollBack();
check(!$blocked($lockReader) && !$blocked($lockBook), 'Rollback thì nhả khóa');

// Đối chứng: mức mặc định đọc snapshot cũ, còn loan_begin() thấy phiếu vừa commit.
foreach (['REPEATABLE READ' => 0, 'loan_begin' => 1] as $level => $expected) {
    $level === 'loan_begin' ? loan_begin(db()) : db()->beginTransaction();
    $before = loan_book_open_count(db(), 14001);
    $id = insert_loan($other, 14002, 14001);
    try {
        $seen = loan_book_open_count(db(), 14001) - $before;
        check($seen === $expected, $level === 'loan_begin'
            ? 'loan_begin() thấy phiếu vừa được giao dịch khác commit'
            : 'Đối chứng REPEATABLE READ: không thấy phiếu vừa commit');
    } finally {
        db()->rollBack();
        delete_loan($other, $id);
    }
}

// Hai tiến trình thật: tiến trình chính giữ khóa và lưu phiếu, tiến trình phụ phải chờ rồi bị từ chối.
$race = static function (int $firstUser, int $firstBook, int $secondUser, int $secondBook, string $code, string $name) use ($today): void {
    loan_begin(db());
    $first = loan_check_borrow(db(), $firstUser, $firstBook, loan_add_days($today, 1), true);
    $process = proc_open(
        [PHP_BINARY, __FILE__, 'child', (string) $secondUser, (string) $secondBook],
        [1 => ['pipe', 'w'], 2 => ['pipe', 'w']],
        $pipes
    );
    fgets($pipes[1]);
    usleep(700000);
    $waiting = proc_get_status($process)['running'];
    $id = insert_loan(db(), $firstUser, $firstBook);
    db()->commit();
    try {
        $second = json_decode((string) stream_get_contents($pipes[1]), true);
        $errors = stream_get_contents($pipes[2]);
        proc_close($process);
        check($first['allowed'] && $waiting, "{$name}: yêu cầu thứ hai phải chờ khóa");
        check(is_array($second) && in_array($code, $second, true), "{$name}: sau khi chờ bị từ chối ({$code})");
        if ($errors !== '') {
            echo $errors;
        }
    } finally {
        delete_loan(db(), $id);
    }
};
$race(14002, 14002, 14001, 14002, 'out_of_stock', 'Hai bạn đọc, cuốn cuối');
$race(14006, 14001, 14006, 14002, 'limit_reached', 'Một bạn đọc, hai đầu sách, còn 1 lượt');

echo "\nPASS: {$passed}  FAIL: {$failed}\n";
exit($failed === 0 ? 0 : 1);
