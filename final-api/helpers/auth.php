<?php

declare(strict_types=1);

require_once __DIR__ . '/response.php';

function ensure_session_started(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }

    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

function current_user(): ?array
{
    ensure_session_started();
    $user = $_SESSION['user'] ?? null;
    return is_array($user) ? $user : null;
}

function require_authenticated_user(): array
{
    $user = current_user();
    if ($user === null) {
        json_response([
            'success' => false,
            'message' => 'Phiên đăng nhập không tồn tại hoặc đã hết hạn. Vui lòng đăng nhập lại.',
        ], 401);
    }

    if (isset($user['status']) && (int) $user['status'] !== 1) {
        json_response([
            'success' => false,
            'message' => 'Tài khoản của bạn đang bị khóa hoặc chưa kích hoạt.',
        ], 403);
    }

    return $user;
}

function require_admin(): array
{
    $user = require_authenticated_user();
    if (($user['role'] ?? '') !== 'admin') {
        json_response([
            'success' => false,
            'message' => 'Bạn không có quyền truy cập chức năng quản lý thể loại (chỉ dành cho thủ thư).',
        ], 403);
    }

    return $user;
}
