<?php

declare(strict_types=1);

require_once __DIR__ . '/../../helpers/auth.php';
require_once __DIR__ . '/../../app/controller/category.php';

start_auth_session();
require_admin();

$method = require_method(['GET', 'POST', 'PUT', 'DELETE']);

if ($method === 'GET') {
    if (isset($_GET['id']) && $_GET['id'] !== '') {
        json_response(true, '', category_detail_controller($_GET['id']));
    }
    if (($_GET['all'] ?? '') === '1') {
        json_response(true, '', category_options_controller());
    }
    json_response(true, '', category_list_controller($_GET));
}

if ($method === 'POST') {
    $validateOnly = ($_GET['validate_only'] ?? '') === '1';
    $data = category_create_controller(read_json_body(), $validateOnly);
    if ($validateOnly) {
        json_response(true, 'Dữ liệu hợp lệ.', $data);
    }
    json_response(true, 'Bạn đã đăng ký thành công thể loại.', $data, 201);
}

if ($method === 'PUT') {
    $validateOnly = ($_GET['validate_only'] ?? '') === '1';
    $data = category_update_controller($_GET['id'] ?? null, read_json_body(), $validateOnly);
    if ($validateOnly) {
        json_response(true, 'Dữ liệu hợp lệ.', $data);
    }
    json_response(true, 'Bạn đã cập nhật thành công thể loại.', $data);
}

$deleted = category_delete_controller($_GET['id'] ?? null);
json_response(true, 'Đã xóa thể loại thành công.', $deleted);
