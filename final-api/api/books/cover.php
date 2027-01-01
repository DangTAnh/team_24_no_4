<?php

declare(strict_types=1);

require_once __DIR__ . '/../../helpers/auth.php';
require_once __DIR__ . '/../../app/controller/book.php';

start_auth_session();
require_admin();

$method = require_method(['POST', 'DELETE']);

if ($method === 'DELETE') {
    $result = book_cover_delete_unused_controller($_GET['filename'] ?? null);
    json_response(true, 'Đã xóa ảnh bìa tạm.', $result);
}

$validateOnly = ($_GET['validate_only'] ?? '') === '1';
$uploaded = book_cover_upload_controller($_FILES, $validateOnly);
if ($validateOnly) {
    json_response(true, 'Ảnh bìa hợp lệ.', $uploaded);
}
json_response(true, 'Tải ảnh bìa thành công.', $uploaded, 201);
