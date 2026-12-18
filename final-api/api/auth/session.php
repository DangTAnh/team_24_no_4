<?php

declare(strict_types=1);

require_once __DIR__ . '/../../helpers/response.php';
require_once __DIR__ . '/../../helpers/auth.php';

send_cors_headers();
ensure_session_started();

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'GET') {
    json_response([
        'success' => true,
        'data' => [
            'user' => current_user(),
        ],
    ]);
}

if ($method === 'POST') {
    $body = read_json_body();
    $role = $body['role'] ?? 'admin';

    if ($role === 'admin') {
        $_SESSION['user'] = [
            'id' => 1,
            'role' => 'admin',
            'code' => 'LIB001',
            'name' => 'Thủ thư Demo',
            'status' => 1,
        ];
    } elseif ($role === 'user') {
        $_SESSION['user'] = [
            'id' => 101,
            'role' => 'user',
            'code' => 'SV001',
            'name' => 'Bạn đọc Demo',
            'status' => 1,
        ];
    } else {
        json_response([
            'success' => false,
            'message' => 'Vai trò không hợp lệ (chỉ hỗ trợ admin hoặc user).',
        ], 422);
    }

    json_response([
        'success' => true,
        'message' => 'Đã chuyển phiên làm việc.',
        'data' => [
            'user' => $_SESSION['user'],
        ],
    ]);
}

if ($method === 'DELETE') {
    $_SESSION = [];
    session_destroy();
    json_response([
        'success' => true,
        'message' => 'Đã đăng xuất.',
    ]);
}

json_response([
    'success' => false,
    'message' => 'Phương thức không được hỗ trợ.',
], 405);
