<?php

declare(strict_types=1);

require_once __DIR__ . '/../../helpers/auth.php';
require_once __DIR__ . '/../../app/controller/book.php';

start_auth_session();
require_admin();
require_method(['POST']);

$uploaded = book_cover_upload_controller($_FILES);
json_response(true, 'Tải ảnh bìa thành công.', $uploaded, 201);
