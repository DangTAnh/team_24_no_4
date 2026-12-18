<?php
declare(strict_types=1);

require_once __DIR__ . '/../app/common/api.php';
require_once __DIR__ . '/../app/model/account.php';

function start_auth_session(): void
{
    api_init([
        'http://localhost:5173', 'http://127.0.0.1:5173',
        'http://localhost:4173', 'http://127.0.0.1:4173',
    ]);
    session_start([
        'name' => 'library_session',
        'use_strict_mode' => 1,
        'cookie_httponly' => true,
        'cookie_secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
        'cookie_samesite' => 'Lax',
    ]);
}

function logout(): void
{
    $_SESSION = [];
    setcookie(session_name(), '', time() - 3600, '/');
    session_destroy();
}

function current_user(): ?array
{
    $account = $_SESSION['admin'] ?? $_SESSION['user'] ?? null;
    if ($account && !account_is_active($account)) {
        logout();
        return null;
    }
    return $account;
}

function require_role(string $role): array
{
    $account = current_user();
    if (!$account) {
        throw new ApiException(401, 'Vui lòng đăng nhập lại.');
    }
    if ($account['role'] !== $role) {
        throw new ApiException(403, 'Bạn không có quyền truy cập chức năng này.');
    }
    return $account;
}

function require_admin(): array
{
    return require_role('admin');
}
