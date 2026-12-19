<?php
declare(strict_types=1);

require_once __DIR__ . '/../final-api/helpers/auth.php';

function check(bool $condition, string $message): void
{
    if (!$condition) {
        throw new RuntimeException($message);
    }
}

session_start();
$db = db();
$db->beginTransaction();
try {
    // Hai tài khoản cùng định danh, khác mật khẩu để kiểm tra thứ tự đăng nhập.
    $login = bin2hex(random_bytes(5)) . '@test.dev';
    $db->prepare('INSERT INTO admins (login_id, password) VALUES (?, ?)')
        ->execute([$login, password_hash('AdminTest24', PASSWORD_DEFAULT)]);
    $db->prepare('INSERT INTO users (name, email, password, status) VALUES (?, ?, ?, 1)')
        ->execute(['Bạn đọc', $login, password_hash('ReaderTest24', PASSWORD_DEFAULT)]);

    try {
        authenticate($login, 'AdminTest24');
        throw new RuntimeException('Đã thử tài khoản thủ thư sau khi khớp email bạn đọc.');
    } catch (ApiException $error) {
        check($error->status === 401, 'Sai mật khẩu phải trả về 401.');
    }

    $_SESSION['user'] = authenticate($login, 'ReaderTest24');
    $reader = require_role('user');
    $db->prepare('UPDATE users SET status = 2 WHERE id = ?')->execute([$reader['id']]);
    check(current_user() === null, 'Tài khoản bị khóa vẫn truy cập được.');
    check(session_status() === PHP_SESSION_NONE, 'Phiên bị khóa chưa được hủy.');
} finally {
    $db->rollBack();
}

echo "Đạt kiểm thử ưu tiên email và khóa tài khoản giữa phiên.\n";
