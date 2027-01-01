<?php

declare(strict_types=1);

require_once __DIR__ . '/../../helpers/auth.php';
require_once __DIR__ . '/../../app/controller/book.php';

start_auth_session();
require_admin();

$method = require_method(['GET', 'POST']);

if ($method === 'GET') {
    json_response(true, '', book_list_controller($_GET));
}

$validateOnly = ($_GET['validate_only'] ?? '') === '1';
$data = book_create_controller(read_json_body(), $validateOnly);
if ($validateOnly) {
    json_response(true, 'Dữ liệu hợp lệ.', $data);
}
json_response(true, 'Bạn đã đăng ký thành công sách.', $data, 201);
