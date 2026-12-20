<?php
declare(strict_types=1);

require_once __DIR__ . '/../common/db.php';

function authenticate(string $login, string $password): array
{
    $invalid = new ApiException(401, 'Tài khoản hoặc mật khẩu không đúng.');
    $query = db()->prepare('SELECT id, email, name, avatar, password, status FROM users WHERE email = ?');
    $query->execute([$login]);
    $reader = $query->fetch();

    // Email đã khớp thì chỉ xác thực bạn đọc, kể cả khi mật khẩu sai.
    if ($reader) {
        if (!password_verify($password, $reader['password'])) {
            throw $invalid;
        }
        if ($reader['status'] === 0) {
            throw new ApiException(403, 'Tài khoản chưa được kích hoạt. Vui lòng kiểm tra email.');
        }
        if ($reader['status'] !== 1) {
            throw new ApiException(403, 'Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.');
        }
        db()->prepare('UPDATE users SET last_login = NOW() WHERE id = ?')->execute([$reader['id']]);
        unset($reader['password'], $reader['status']);
        return $reader + ['role' => 'user'];
    }

    $query = db()->prepare('SELECT id, login_id, password FROM admins WHERE login_id = ? AND actived_flag = 1');
    $query->execute([$login]);
    $admin = $query->fetch();
    if (!$admin || !password_verify($password, $admin['password'])) {
        throw $invalid;
    }
    return ['id' => $admin['id'], 'login_id' => $admin['login_id'], 'role' => 'admin'];
}

function account_is_active(array $account): bool
{
    $sql = $account['role'] === 'admin'
        ? 'SELECT actived_flag FROM admins WHERE id = ?'
        : 'SELECT status FROM users WHERE id = ?';
    $query = db()->prepare($sql);
    $query->execute([$account['id']]);
    return $query->fetchColumn() === 1;
}
